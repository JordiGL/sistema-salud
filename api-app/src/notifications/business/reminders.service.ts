import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../database/persistence/prisma.service.js';
import { SettingsRepository } from '../../settings/persistence/settings.repository.js';
import { NotificationsService } from './notifications.service.js';
import { buildReminderMessage } from './notification-message.js';
import {
  DEFAULT_REMINDER,
  isReminderDue,
  parseReminderConfig,
  type ReminderConfig,
} from './reminder.js';

const CONFIG_KEY = 'reminder';
const STATE_KEY = 'reminder_state';

/** Configuración del recordatorio y su envío (lo lanza el programador cada 5 minutos). */
@Injectable()
export class RemindersService {
  private readonly logger = new Logger(RemindersService.name);

  constructor(
    private readonly settings: SettingsRepository,
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  async getConfig(): Promise<ReminderConfig> {
    const stored = await this.settings.getValue(CONFIG_KEY);
    if (stored === null) return DEFAULT_REMINDER;
    try {
      return parseReminderConfig(stored);
    } catch {
      return DEFAULT_REMINDER;
    }
  }

  async updateConfig(input: unknown): Promise<ReminderConfig> {
    const config = parseReminderConfig(input);
    await this.settings.setValue(CONFIG_KEY, config);
    return config;
  }

  /** Envía el recordatorio ahora a todos los dispositivos, sin contar como el aviso del día. */
  async sendTest(): Promise<{ devices: number }> {
    const config = await this.getConfig();
    const devices = await this.notifications.sendToAll((locale) =>
      buildReminderMessage(config.everyDays, locale),
    );
    return { devices };
  }

  /** Envía el recordatorio si toca. Devuelve si se ha enviado. */
  async run(now = new Date()): Promise<{ sent: boolean }> {
    const [config, state, lastRecord] = await Promise.all([
      this.getConfig(),
      this.settings.getValue(STATE_KEY) as Promise<{
        lastSentAt?: string;
      } | null>,
      this.prisma.healthMetric.findFirst({
        orderBy: { createdAt: 'desc' },
        select: { createdAt: true },
      }),
    ]);
    const lastSentAt = state?.lastSentAt ? new Date(state.lastSentAt) : null;

    const due = isReminderDue({
      config,
      now,
      lastRecordAt: lastRecord?.createdAt ?? null,
      lastSentAt,
    });
    if (!due) return { sent: false };

    // Se guarda antes de enviar: si el programador se repite, no llegan dos avisos.
    await this.settings.setValue(STATE_KEY, { lastSentAt: now.toISOString() });
    const count = await this.notifications.sendToAll((locale) =>
      buildReminderMessage(config.everyDays, locale),
    );
    this.logger.log(`Recordatorio enviado a ${count} dispositivo(s).`);
    return { sent: true };
  }
}
