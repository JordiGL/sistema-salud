import type { Device, DevicePairing } from '../../generated/prisma/client.js';
import type {
  DeviceStatus,
  NewDevice,
  NewPairing,
  Peripheral,
} from './device.repository.js';

/** Solo para tests: DeviceRepository en memoria. */
export function memoryDeviceRepository() {
  const rows: Device[] = [];
  const pairings: DevicePairing[] = [];
  let nextId = 1;
  const active = () => rows.filter((d) => !d.revokedAt);
  return {
    rows,
    pairings,
    createPairing: (data: NewPairing) => {
      pairings.push({
        ...data,
        id: `k${nextId++}`,
        createdAt: new Date(),
        usedAt: null,
      });
      return Promise.resolve();
    },
    consumePairing: (codeHash: string, now: Date) => {
      const row = pairings.find(
        (p) => p.codeHash === codeHash && !p.usedAt && p.expiresAt > now,
      );
      if (row) row.usedAt = now;
      return Promise.resolve(row ?? null);
    },
    create: (data: NewDevice) => {
      const row: Device = {
        ...data,
        id: `d${nextId++}`,
        createdAt: new Date(),
        lastSeenAt: null,
        lastReadingAt: null,
        battery: null,
        nearby: null,
        peripherals: null,
        revokedAt: null,
      };
      rows.push(row);
      return Promise.resolve(row);
    },
    findByProfile: (profileId: string) =>
      Promise.resolve(active().filter((d) => d.profileId === profileId)),
    findActiveByTokenHash: (tokenHash: string) =>
      Promise.resolve(active().find((d) => d.tokenHash === tokenHash) ?? null),
    update: (
      profileId: string,
      id: string,
      data: { name?: string; revokedAt?: Date },
    ) => {
      const row = active().find(
        (d) => d.id === id && d.profileId === profileId,
      );
      if (row) Object.assign(row, data);
      return Promise.resolve(!!row);
    },
    replaceToken: (id: string, tokenHash: string) => {
      const row = active().find((d) => d.id === id);
      if (row) row.tokenHash = tokenHash;
      return Promise.resolve(!!row);
    },
    setPeripherals: (id: string, list: Peripheral[]) => {
      rows.find((d) => d.id === id)!.peripherals = list.map((p) => ({ ...p }));
      return Promise.resolve();
    },
    saveStatus: (id: string, data: DeviceStatus) => {
      Object.assign(
        rows.find((d) => d.id === id)!,
        data,
      );
      return Promise.resolve();
    },
  };
}
