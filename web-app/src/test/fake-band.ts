import { vi } from 'vitest';

/** Banda de pulso de mentira, con lo que usa la app de Web Bluetooth. */
export function fakeBand(name = 'H6M 123') {
  let onValue: (() => void) | undefined;
  let onDrop: (() => void) | undefined;
  const characteristic = {
    value: undefined as DataView | undefined,
    startNotifications: async () => {},
    addEventListener: (_type: string, listener: () => void) => {
      onValue = listener;
    },
    removeEventListener: () => {
      onValue = undefined;
    },
  };
  const disconnect = vi.fn();
  const device = {
    name,
    gatt: {
      connect: async () => ({ getPrimaryService: async () => ({ getCharacteristic: async () => characteristic }) }),
      disconnect,
    },
    addEventListener: (_type: string, listener: () => void) => {
      onDrop = listener;
    },
    removeEventListener: () => {
      onDrop = undefined;
    },
  };
  return {
    bluetooth: { requestDevice: async () => device },
    disconnect,
    send: (...bytes: number[]) => {
      characteristic.value = new DataView(new Uint8Array(bytes).buffer);
      onValue?.();
    },
    drop: () => onDrop?.(),
  };
}
