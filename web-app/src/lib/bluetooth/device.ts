/** Lo poco de Web Bluetooth que usa la app (TypeScript no trae sus tipos). */

export interface HeartRateDevice {
  name?: string;
  gatt?: {
    connect(): Promise<{ getPrimaryService(uuid: string): Promise<Service> }>;
    disconnect(): void;
  };
  addEventListener(type: 'gattserverdisconnected', listener: () => void): void;
  removeEventListener(type: 'gattserverdisconnected', listener: () => void): void;
}
interface Service {
  getCharacteristic(uuid: string | number): Promise<Characteristic>;
}
interface Characteristic {
  value?: DataView;
  writeValue(value: BufferSource): Promise<void>;
  startNotifications(): Promise<unknown>;
  addEventListener(type: 'characteristicvaluechanged', listener: () => void): void;
  removeEventListener(type: 'characteristicvaluechanged', listener: () => void): void;
}
type BluetoothApi = { requestDevice(options: { filters: { services: string[] }[] }): Promise<HeartRateDevice> };

const api = () => (typeof navigator === 'undefined' ? undefined : (navigator as { bluetooth?: BluetoothApi }).bluetooth);

/** Solo Chrome y Edge (Android y ordenador); en iPhone no existe. */
export const hasBluetooth = () => !!api();

/** Abre la lista de aparatos con pulso. Tiene que llamarse desde un toque. */
export const chooseHeartRateDevice = () => api()!.requestDevice({ filters: [{ services: ['heart_rate'] }] });

/** Abre la lista de los aparatos que sabe leer una base. Tiene que llamarse desde un toque. */
export const chooseHealthDevice = () =>
  api()!.requestDevice({ filters: ['heart_rate', 'blood_pressure', 'pulse_oximeter', 'weight_scale', 'glucose', 'health_thermometer'].map((service) => ({ services: [service] })) });

/** Conecta y avisa de cada dato que llega. Devuelve cómo dejar de escuchar y desconectar. */
export async function listenHeartRate(
  device: HeartRateDevice,
  onData: (data: DataView) => void,
  onDisconnect: () => void,
): Promise<() => void> {
  const server = await device.gatt!.connect();
  const service = await server.getPrimaryService('heart_rate');
  const characteristic = await service.getCharacteristic('heart_rate_measurement');
  const listener = () => characteristic.value && onData(characteristic.value);
  characteristic.addEventListener('characteristicvaluechanged', listener);
  device.addEventListener('gattserverdisconnected', onDisconnect);
  const stop = () => {
    characteristic.removeEventListener('characteristicvaluechanged', listener);
    device.removeEventListener('gattserverdisconnected', onDisconnect);
    device.gatt?.disconnect();
  };
  try {
    await characteristic.startNotifications();
  } catch (error) {
    stop();
    throw error;
  }
  return stop;
}

interface Readable {
  service: string;
  /** Vale la primera que tenga el aparato. */
  characteristics: (string | number)[];
  /** Lo que se espera a la medición. */
  timeoutMs: number;
  /** Algunos envían primero las que tienen guardadas: vale la última antes de este silencio. */
  quietMs?: number;
}
const READABLE = {
  // Con tiempo para hacer la medición después de pulsar.
  bloodPressure: { service: 'blood_pressure', characteristics: ['blood_pressure_measurement'], timeoutMs: 120_000, quietMs: 2_000 },
  // Medición suelta (0x2A5E) o, si no la tiene, la continua (0x2A5F).
  spo2: { service: 'pulse_oximeter', characteristics: [0x2a5e, 0x2a5f], timeoutMs: 60_000 },
  glucose: { service: 'glucose', characteristics: ['glucose_measurement'], timeoutMs: 30_000 },
  temperature: { service: 'health_thermometer', characteristics: ['temperature_measurement'], timeoutMs: 30_000 },
} satisfies Record<string, Readable>;

export type ReadableKind = keyof typeof READABLE;

/**
 * Elige un aparato, espera su medición y la devuelve ya interpretada.
 * Tiene que llamarse desde un toque. Falla si no llega nada a tiempo o el aparato no sigue el estándar.
 */
export async function readHealthDevice<T>(
  kind: ReadableKind,
  parse: (data: DataView) => T | null,
): Promise<{ value: T; name: string }> {
  const { service: serviceName, characteristics, timeoutMs, quietMs }: Readable = READABLE[kind];
  const device = await api()!.requestDevice({ filters: [{ services: [serviceName] }] });
  const server = await device.gatt!.connect();
  try {
    const service = await server.getPrimaryService(serviceName);
    let found: Characteristic | undefined;
    for (const uuid of characteristics) {
      found = await service.getCharacteristic(uuid).catch(() => undefined);
      if (found) break;
    }
    if (!found) throw new Error('unsupported');
    const characteristic = found;
    const value = await new Promise<T>((resolve, reject) => {
      let last: T | null = null;
      let quiet: ReturnType<typeof setTimeout> | undefined;
      const finish = () => {
        clearTimeout(timer);
        clearTimeout(quiet);
        device.removeEventListener('gattserverdisconnected', onDisconnect);
        if (last === null) reject(new Error('timeout'));
        else resolve(last);
      };
      const timer = setTimeout(finish, timeoutMs);
      // Muchos se desconectan nada más enviar.
      const onDisconnect = () => finish();
      device.addEventListener('gattserverdisconnected', onDisconnect);
      const listener = () => {
        const parsed = characteristic.value ? parse(characteristic.value) : null;
        if (parsed === null) return;
        last = parsed;
        if (!quietMs) return finish();
        clearTimeout(quiet);
        quiet = setTimeout(finish, quietMs);
      };
      characteristic.addEventListener('characteristicvaluechanged', listener);
      (async () => {
        await characteristic.startNotifications();
        // Un glucómetro guarda sus lecturas: se le pide la última (control de acceso a los registros).
        if (kind === 'glucose') {
          const control = await service.getCharacteristic('record_access_control_point');
          await control.startNotifications();
          await control.writeValue(new Uint8Array([0x01, 0x06]));
        }
      })().catch(reject);
    });
    return { value, name: (device.name || 'Bluetooth').slice(0, 60) };
  } finally {
    device.gatt?.disconnect();
  }
}
