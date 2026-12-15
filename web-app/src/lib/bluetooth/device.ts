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
  api()!.requestDevice({ filters: ['heart_rate', 'blood_pressure', 'pulse_oximeter', 'weight_scale'].map((service) => ({ services: [service] })) });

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
