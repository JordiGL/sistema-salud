import { describe, it, expect, vi, beforeEach } from 'vitest';
import { RemindersService } from './reminders.service.js';
import type { DeviceRepository } from '../../devices/persistence/device.repository.js';
import type { SettingsRepository } from '../../settings/persistence/settings.repository.js';
import type { HealthRepository } from '../../health/persistence/health.repository.js';
import type { NotificationsService } from './notifications.service.js';

describe('RemindersService', () => {
  const config = { enabled: true, everyDays: 1, hour: 20, minute: 0 };
  let settings: {
    getValue: ReturnType<typeof vi.fn>;
    setValue: ReturnType<typeof vi.fn>;
    findAllByKey: ReturnType<typeof vi.fn>;
  };
  let sendToUser: ReturnType<typeof vi.fn>;
  let sendToProfile: ReturnType<typeof vi.fn>;
  let findLastMetricDate: ReturnType<typeof vi.fn>;
  let service: RemindersService;

  let findByProfile: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    settings = {
      getValue: vi.fn((_profileId: string, key: string) =>
        Promise.resolve(key === 'reminder' ? config : null),
      ),
      setValue: vi.fn(),
      findAllByKey: vi.fn().mockResolvedValue([
        { profileId: 'p1', value: config },
        { profileId: 'p2', value: { ...config, enabled: false } },
      ]),
    };
    sendToUser = vi.fn().mockResolvedValue(2);
    sendToProfile = vi.fn().mockResolvedValue(3);
    findLastMetricDate = vi.fn().mockResolvedValue(null);
    findByProfile = vi.fn(() => Promise.resolve([]));
    service = new RemindersService(
      settings as unknown as SettingsRepository,
      { findLastMetricDate } as unknown as HealthRepository,
      { sendToUser, sendToProfile } as unknown as NotificationsService,
      { findByProfile } as unknown as DeviceRepository,
    );
  });

  it('la prueba envía a los dispositivos de la cuenta y no cuenta como el aviso del día', async () => {
    await expect(service.sendTest('p1', 'u1')).resolves.toEqual({
      devices: 2,
    });
    expect(settings.getValue).toHaveBeenCalledWith('p1', 'reminder');
    expect(sendToUser).toHaveBeenCalledWith('u1', 'p1', expect.any(Function));
    expect(settings.setValue).not.toHaveBeenCalled();
  });

  it('el envío programado avisa por perfil y guarda la fecha antes de enviar', async () => {
    // 19:30 UTC en invierno = 20:30 en Madrid; sin registros.
    await expect(
      service.run(new Date('2026-01-15T19:30:00Z')),
    ).resolves.toEqual({ sent: 1 });
    expect(findLastMetricDate).toHaveBeenCalledWith('p1');
    expect(settings.setValue).toHaveBeenCalledWith('p1', 'reminder_state', {
      lastSentAt: '2026-01-15T19:30:00.000Z',
    });
    // p2 lo tiene desactivado.
    expect(sendToProfile).toHaveBeenCalledTimes(1);
    expect(sendToProfile).toHaveBeenCalledWith(
      'p1',
      'reminders',
      expect.any(Function),
    );
  });

  it('un perfil que falla no impide avisar a los demás', async () => {
    settings.findAllByKey.mockResolvedValue([
      { profileId: 'roto', value: config },
      { profileId: 'p1', value: config },
    ]);
    // Los perfiles se procesan en orden: falla el primero.
    findLastMetricDate.mockRejectedValueOnce(new Error('fallo'));
    await expect(
      service.run(new Date('2026-01-15T19:30:00Z')),
    ).resolves.toEqual({ sent: 1 });
  });

  it('avisa una sola vez de una base que lleva más de un día sin conectarse', async () => {
    const stored = new Map<string, unknown>();
    settings.getValue = vi.fn((_: string, key: string) =>
      Promise.resolve(stored.get(key) ?? null),
    );
    settings.setValue = vi.fn((_: string, key: string, value: unknown) => {
      stored.set(key, value);
      return Promise.resolve();
    });
    settings.findAllByKey = vi.fn((key: string) =>
      Promise.resolve(
        key === 'device_options'
          ? [{ profileId: 'p1', value: { offlineNotify: true } }]
          : [],
      ),
    );
    const now = new Date('2026-01-15T12:00:00Z');
    findByProfile.mockResolvedValue([
      { id: 'd1', name: 'Casa', lastSeenAt: new Date('2026-01-14T10:00:00Z') },
      { id: 'd2', name: 'Bien', lastSeenAt: new Date('2026-01-15T11:00:00Z') },
      { id: 'd3', name: 'Nueva', lastSeenAt: null },
    ]);
    await service.run(now);
    await service.run(now);
    expect(sendToProfile).toHaveBeenCalledTimes(1);
  });
});
