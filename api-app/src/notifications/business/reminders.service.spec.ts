import { describe, it, expect, vi, beforeEach } from 'vitest';
import { RemindersService } from './reminders.service.js';
import type { SettingsRepository } from '../../settings/persistence/settings.repository.js';
import type { PrismaService } from '../../database/persistence/prisma.service.js';
import type { NotificationsService } from './notifications.service.js';

describe('RemindersService', () => {
  const config = { enabled: true, everyDays: 1, hour: 20, minute: 0 };
  let settings: {
    getValue: ReturnType<typeof vi.fn>;
    setValue: ReturnType<typeof vi.fn>;
  };
  let sendToAll: ReturnType<typeof vi.fn>;
  let service: RemindersService;

  beforeEach(() => {
    settings = {
      getValue: vi.fn((key: string) =>
        Promise.resolve(key === 'reminder' ? config : null),
      ),
      setValue: vi.fn(),
    };
    sendToAll = vi.fn().mockResolvedValue(2);
    const prisma = {
      healthMetric: { findFirst: vi.fn().mockResolvedValue(null) },
    };
    service = new RemindersService(
      settings as unknown as SettingsRepository,
      prisma as unknown as PrismaService,
      { sendToAll } as unknown as NotificationsService,
    );
  });

  it('la prueba envía a todos y no cuenta como el aviso del día', async () => {
    await expect(service.sendTest()).resolves.toEqual({ devices: 2 });
    expect(sendToAll).toHaveBeenCalledTimes(1);
    expect(settings.setValue).not.toHaveBeenCalled();
  });

  it('el envío programado guarda la fecha antes de enviar', async () => {
    // 19:30 UTC en invierno = 20:30 en Madrid; sin registros.
    await expect(
      service.run(new Date('2026-01-15T19:30:00Z')),
    ).resolves.toEqual({ sent: true });
    expect(settings.setValue).toHaveBeenCalledWith('reminder_state', {
      lastSentAt: '2026-01-15T19:30:00.000Z',
    });
    expect(sendToAll).toHaveBeenCalledTimes(1);
  });
});
