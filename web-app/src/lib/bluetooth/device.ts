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
  getCharacteristic(uuid: string): Promise<Characteristic>;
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

const READABLE = {
  glucose: { service: 'glucose', characteristic: 'glucose_measurement' },
  temperature: { service: 'health_thermometer', characteristic: 'temperature_measurement' },
} as const;

/** Segundos que se espera a que el aparato envíe su medición. */
const READ_TIMEOUT_MS = 30_000;

/**
 * Elige un glucómetro o un termómetro, le pide su última medición y la devuelve ya en mg/dL o °C.
 * Tiene que llamarse desde un toque. Falla si no llega nada a tiempo o el aparato no sigue el estándar.
 */
export async function readHealthDevice(
  kind: keyof typeof READABLE,
  parse: (data: DataView) => number | null,
): Promise<{ value: number; name: string }> {
  const { service: serviceName, characteristic: characteristicName } = READABLE[kind];
  const device = await api()!.requestDevice({ filters: [{ services: [serviceName] }] });
  const server = await device.gatt!.connect();
  try {
    const service = await server.getPrimaryService(serviceName);
    const characteristic = await service.getCharacteristic(characteristicName);
    const value = await new Promise<number>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('timeout')), READ_TIMEOUT_MS);
      const onDisconnect = () => reject(new Error('disconnected'));
      device.addEventListener('gattserverdisconnected', onDisconnect);
      const listener = () => {
        const parsed = characteristic.value ? parse(characteristic.value) : null;
        if (parsed === null) return;
        clearTimeout(timer);
        device.removeEventListener('gattserverdisconnected', onDisconnect);
        resolve(parsed);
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
