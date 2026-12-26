import { describe, it, expect } from 'vitest';
import { BackupService } from './backup.service.js';
import type { BackupStateRepository } from '../persistence/backup-state.repository.js';
import { memoryBackupStateRepository } from '../persistence/memory-backup-state.repository.js';

const service = (lastAt: Date | null) => {
  const state = memoryBackupStateRepository(lastAt);
  return {
    state,
    service: new BackupService(state as unknown as BackupStateRepository),
  };
};
const LAST = new Date('2026-01-10T19:00:00Z');
const day = (n: number, minutes = 0) =>
  new Date(LAST.getTime() + n * 86_400_000 + minutes * 60_000);

describe('BackupService', () => {
  it('va con retraso a partir de 3 días, y si no hay ninguna copia apuntada', async () => {
    const { service: backups } = service(LAST);
    expect(await backups.status(day(3))).toEqual({ lastAt: LAST, late: false });
    expect(await backups.status(day(3, 5))).toEqual({
      lastAt: LAST,
      late: true,
    });
    expect(await service(null).service.status()).toEqual({
      lastAt: null,
      late: true,
    });
  });

  it('avisa una vez y lo repite a los 3 días si sigue sin haber copia', async () => {
    const { service: backups } = service(LAST);
    expect(await backups.daysToWarn(day(2))).toBeNull();
    expect(await backups.daysToWarn(day(3, 5))).toBe(3);
    expect(await backups.daysToWarn(day(3, 10))).toBeNull();
    expect(await backups.daysToWarn(day(5))).toBeNull();
    expect(await backups.daysToWarn(day(6, 10))).toBe(6);
  });

  it('con una copia nueva deja de avisar', async () => {
    const { service: backups, state } = service(LAST);
    expect(await backups.daysToWarn(day(4))).toBe(4);
    state.record(day(4, 30));
    expect(await backups.daysToWarn(day(7))).toBeNull();
    expect(await backups.daysToWarn(day(7, 35))).toBe(3);
  });

  it('sin ninguna copia apuntada no envía avisos', async () => {
    expect(await service(null).service.daysToWarn(day(30))).toBeNull();
  });
});
