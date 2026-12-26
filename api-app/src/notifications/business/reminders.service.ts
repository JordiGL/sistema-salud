import { Injectable, Logger } from '@nestjs/common';
import { HealthRepository } from '../../health/persistence/health.repository.js';
import { SettingsRepository } from '../../settings/persistence/settings.repository.js';
import { DeviceRepository } from '../../devices/persistence/device.repository.js';
import { BackupService } from '../../admin/business/backup.service.js';
import { NotificationsService } from './notifications.service.js';
import {
  buildBackupMessage,
  buildOfflineMessage,
  buildReminderMessage,
} from './notification-message.js';
import {
  DEFAULT_REMINDER,
  isDaytime,
  isReminderDue,
  parseReminderConfig,
  type ReminderConfig,
} from './reminder.js';

const CONFIG_KEY = 'reminder';
const STATE_KEY = 'reminder_state';
/** Opciones de las bases (las guarda el módulo de bases). */
const DEVICE_OPTIONS_KEY = 'device_options';
const OFFLINE_STATE_KEY = 'device_offline_notified';
const OFFLINE_MS = 24 * 60 * 60_000;

/**
 * Recordatorio de cada perfil y su envío (lo lanza el programador cada 5 minutos). Llega a
 * los dispositivos de las cuentas que han activado los recordatorios de ese perfil.
 */
@Injectable()
export class RemindersService {
  private readonly logger = new Logger(RemindersService.name);

  constructor(
    private readonly settings: SettingsRepository,
    private readonly health: HealthRepository,
    private readonly notifications: NotificationsService,
    private readonly devices: DeviceRepository,
    private readonly backups: BackupService,
  ) {}

  async getConfig(profileId: string): Promise<ReminderConfig> {
    return toConfig(await this.settings.getValue(profileId, CONFIG_KEY));
  }

  async updateConfig(
    profileId: string,
    input: unknown,
  ): Promise<ReminderConfig> {
    const config = parseReminderConfig(input);
    await this.settings.setValue(profileId, CONFIG_KEY, config);
    return config;
  }

  /**
   * Envía ahora el recordatorio del perfil a los dispositivos de la cuenta que lo pide,
   * sin contar como el aviso del día.
   */
  async sendTest(
    profileId: string,
    userId: string,
  ): Promise<{ devices: number }> {
    const config = await this.getConfig(profileId);
    const devices = await this.notifications.sendToUser(
      userId,
      profileId,
      (locale, profile) =>
        buildReminderMessage(config.everyDays, locale, profile),
    );
    return { devices };
  }

  /** Envía los recordatorios que tocan. Devuelve a cuántos perfiles. */
  async run(now = new Date()): Promise<{ sent: number }> {
    // Sin configuración guardada el recordatorio está desactivado (DEFAULT_REMINDER).
    const stored = await this.settings.findAllByKey(CONFIG_KEY);
    let sent = 0;
    for (const { profileId, value } of stored) {
      try {
        if (await this.runProfile(profileId, toConfig(value), now)) sent++;
      } catch (error) {
        // Un perfil con problemas no impide avisar a los demás.
        this.logger.error(
          `Recordatorio del perfil ${profileId}: ${String(error)}`,
        );
      }
    }
    await this.notifyOfflineDevices(now);
    await this.notifyLateBackup(now);
    return { sent };
  }

  /** Demasiados días sin copia de seguridad: a los administradores, y no de noche. */
  private async notifyLateBackup(now: Date) {
    if (!isDaytime(now)) return;
    try {
      const days = await this.backups.daysToWarn(now);
      if (days === null) return;
      const count = await this.notifications.sendToAdmins((locale) =>
        buildBackupMessage(days, locale),
      );
      this.logger.log(
        `${days} días sin copia: avisado a ${count} dispositivo(s).`,
      );
    } catch (error) {
      this.logger.error(`Aviso de la copia de seguridad: ${String(error)}`);
    }
  }

  /**
   * Bases que llevan más de un día sin conectarse, en los perfiles que han pedido aviso.
   * Una vez por desconexión: se recuerda la última conexión de la que ya se avisó.
   */
  private async notifyOfflineDevices(now: Date) {
    for (const { profileId, value } of await this.settings.findAllByKey(
      DEVICE_OPTIONS_KEY,
    )) {
      if (!(value as { offlineNotify?: boolean } | null)?.offlineNotify) {
        continue;
      }
      try {
        const notified = {
          ...((await this.settings.getValue(
            profileId,
            OFFLINE_STATE_KEY,
          )) as Record<string, string> | null),
        };
        for (const device of await this.devices.findByProfile(profileId)) {
          const seen = device.lastSeenAt;
          if (!seen || now.getTime() - seen.getTime() <= OFFLINE_MS) continue;
          if (notified[device.id] === seen.toISOString()) continue;
          notified[device.id] = seen.toISOString();
          await this.settings.setValue(profileId, OFFLINE_STATE_KEY, notified);
          await this.notifications.sendToProfile(
            profileId,
            'alerts',
            (locale, profile) =>
              buildOfflineMessage(device.name, locale, profile),
          );
        }
      } catch (error) {
        this.logger.error(`Bases del perfil ${profileId}: ${String(error)}`);
      }
    }
  }

  private async runProfile(
    profileId: string,
    config: ReminderConfig,
    now: Date,
  ): Promise<boolean> {
    if (!config.enabled) return false;
    const [state, lastRecord] = await Promise.all([
      this.settings.getValue(profileId, STATE_KEY) as Promise<{
        lastSentAt?: string;
      } | null>,
      this.health.findLastMetricDate(profileId),
    ]);
    const lastSentAt = state?.lastSentAt ? new Date(state.lastSentAt) : null;

    const due = isReminderDue({
      config,
      now,
      lastRecordAt: lastRecord,
      lastSentAt,
    });
    if (!due) return false;

    // Se guarda antes de enviar: si el programador se repite, no llegan dos avisos.
    await this.settings.setValue(profileId, STATE_KEY, {
      lastSentAt: now.toISOString(),
    });
    const count = await this.notifications.sendToProfile(
      profileId,
      'reminders',
      (locale, profile) =>
        buildReminderMessage(config.everyDays, locale, profile),
    );
    this.logger.log(`Recordatorio enviado a ${count} dispositivo(s).`);
    return true;
  }
}

/** Configuración guardada, o la de por defecto si no hay o no es válida. */
function toConfig(stored: unknown): ReminderConfig {
  if (stored === null) return DEFAULT_REMINDER;
  try {
    return parseReminderConfig(stored);
  } catch {
    return DEFAULT_REMINDER;
  }
}
