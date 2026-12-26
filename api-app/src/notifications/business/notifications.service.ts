import {
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { sendNotification, setVapidDetails } from 'web-push';
import {
  PushSubscriptionRepository,
  type AlertKind,
} from '../persistence/push-subscription.repository.js';
import { SettingsService } from '../../settings/business/settings.service.js';
import { ProfilesService } from '../../profiles/business/profiles.service.js';
import {
  computeStatuses,
  worstStatus,
  type HealthStatus,
  type StatusMetric,
} from '../../settings/business/metric-status.js';
import {
  buildAlertMessage,
  buildTestMessage,
  toLocale,
  type NotificationLocale,
  type ProfileLabel,
  type PushPayload,
} from './notification-message.js';

export interface SubscribeInput {
  endpoint: string;
  p256dh: string;
  auth: string;
  minLevel: 'danger' | 'warning';
  locale: string;
}

/**
 * Notificaciones push. Necesita las variables VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY
 * y VAPID_SUBJECT; sin ellas, las notificaciones quedan desactivadas.
 */
/** Con más días, un registro ya no avisa. */
const MAX_ALERT_AGE_MS = 7 * 86_400_000;

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);
  private configured: boolean | null = null;

  constructor(
    private readonly repository: PushSubscriptionRepository,
    private readonly settings: SettingsService,
    private readonly profiles: ProfilesService,
  ) {}

  /**
   * Cómo se nombra el perfil en un aviso: siempre su id (para abrirlo al tocarlo) y su
   * nombre solo si la cuenta que lo recibe tiene más de un perfil.
   */
  private label(
    profileId: string,
    name: string | null,
    profileCount: number,
  ): ProfileLabel {
    return profileCount > 1 && name
      ? { id: profileId, name }
      : { id: profileId };
  }

  /** Motivo por el que las claves VAPID no son válidas (null si lo son o no se han probado). */
  private configError: string | null = null;

  private ensureConfigured(): boolean {
    if (this.configured !== null) return this.configured;
    // Sin espacios ni saltos de línea al principio o al final (fácil de colar al pegarlas en Vercel).
    const publicKey = process.env.VAPID_PUBLIC_KEY?.trim();
    const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
    const subject = process.env.VAPID_SUBJECT?.trim();

    if (!publicKey || !privateKey || !subject) {
      this.configError = 'faltan las claves VAPID';
      this.logger.warn(`Notificaciones desactivadas: ${this.configError}.`);
      this.configured = false;
      return false;
    }
    try {
      setVapidDetails(subject, publicKey, privateKey);
      this.configured = true;
    } catch (error) {
      // Claves con formato incorrecto: desactivadas siempre (no solo la primera vez), con el motivo.
      this.configError = error instanceof Error ? error.message : String(error);
      this.logger.error(`Claves VAPID no válidas: ${this.configError}`);
      this.configured = false;
    }
    return this.configured;
  }

  private notConfigured() {
    return new ServiceUnavailableException(
      `Notificaciones no configuradas: ${this.configError ?? 'faltan las claves VAPID'}`,
    );
  }

  /** Clave pública que el navegador necesita para suscribirse. */
  getPublicKey(): { publicKey: string } {
    if (!this.ensureConfigured()) throw this.notConfigured();
    return { publicKey: process.env.VAPID_PUBLIC_KEY!.trim() };
  }

  async subscribe(userId: string, input: SubscribeInput): Promise<void> {
    await this.repository.upsert({
      ...input,
      userId,
      locale: toLocale(input.locale),
    });
  }

  async unsubscribe(userId: string, endpoint: string): Promise<void> {
    await this.repository.deleteByEndpoint(endpoint, userId);
  }

  async sendTest(userId: string, endpoint: string): Promise<void> {
    if (!this.ensureConfigured()) throw this.notConfigured();
    const subscription = await this.repository.findByEndpoint(userId, endpoint);
    if (!subscription) throw new NotFoundException('Dispositivo no suscrito');
    await this.send(
      subscription,
      buildTestMessage(toLocale(subscription.locale)),
    );
  }

  /**
   * Avisa si el registro nuevo está en aviso o alerta, a los dispositivos de las cuentas
   * que han activado las alertas de ese perfil. El estado se calcula con los umbrales del
   * perfil; `loadAll` carga sus registros, solo si el nuevo lleva peso o CA125 (dependen de
   * los anteriores) y hay alguien suscrito. Devuelve si había a quién avisar. Nunca lanza:
   * un fallo aquí no debe impedir guardar el registro.
   *
   * Un registro de hace más de una semana no avisa: al subir un análisis antiguo, o al apuntar
   * algo pasado, llegaría a toda la familia como si fuera de hoy.
   */
  async notifyNewMetric(
    profileId: string,
    metric: StatusMetric,
    loadAll: () => Promise<StatusMetric[]>,
  ): Promise<boolean> {
    try {
      if (!this.ensureConfigured()) return false;
      if (Date.now() - +new Date(metric.createdAt) > MAX_ALERT_AGE_MS) {
        return false;
      }
      const subscriptions = await this.repository.findForProfile(
        profileId,
        'alerts',
      );
      if (subscriptions.length === 0) return false;

      const needsHistory = metric.weight != null || metric.ca125 != null;
      const [all, thresholds, name, custom] = await Promise.all([
        needsHistory ? loadAll() : [metric],
        this.settings.getThresholds(profileId),
        this.profiles.getName(profileId),
        this.settings.getCustomMeasures(profileId),
      ]);
      const statuses = computeStatuses(all, thresholds, custom).get(metric.id);
      if (!statuses) return false;
      const level = worstStatus(Object.values(statuses) as HealthStatus[]);
      if (level === 'normal') return false;

      const targets = subscriptions.filter(
        (s) => level === 'danger' || s.minLevel === 'warning',
      );
      await Promise.all(
        targets.map((s) =>
          this.send(
            s,
            buildAlertMessage(
              metric,
              statuses,
              level,
              toLocale(s.locale),
              this.label(profileId, name, s.profileCount),
              custom,
            ),
          ),
        ),
      );
      return targets.length > 0;
    } catch (error) {
      this.logger.error(`No se pudo enviar la notificación: ${String(error)}`);
      return false;
    }
  }

  /**
   * Envía un mensaje a los dispositivos de las cuentas que han activado ese aviso del
   * perfil, cada uno en su idioma. Devuelve a cuántos.
   */
  async sendToProfile(
    profileId: string,
    kind: AlertKind,
    build: (locale: NotificationLocale, profile: ProfileLabel) => PushPayload,
  ): Promise<number> {
    if (!this.ensureConfigured()) return 0;
    const [targets, name] = await Promise.all([
      this.repository.findForProfile(profileId, kind),
      this.profiles.getName(profileId),
    ]);
    return this.sendEach(targets, (locale, target) =>
      build(locale, this.label(profileId, name, target.profileCount)),
    );
  }

  /** Envía un mensaje sobre un perfil a los dispositivos de una cuenta. Devuelve a cuántos. */
  async sendToUser(
    userId: string,
    profileId: string,
    build: (locale: NotificationLocale, profile: ProfileLabel) => PushPayload,
  ): Promise<number> {
    if (!this.ensureConfigured()) return 0;
    const [devices, name, count] = await Promise.all([
      this.repository.findForUser(userId),
      this.profiles.getName(profileId),
      this.repository.countProfiles(userId),
    ]);
    const profile = this.label(profileId, name, count);
    return this.sendEach(devices, (locale) => build(locale, profile));
  }

  /** Envía un mensaje sobre la app (de ningún perfil) a los administradores. Devuelve a cuántos. */
  async sendToAdmins(
    build: (locale: NotificationLocale) => PushPayload,
  ): Promise<number> {
    if (!this.ensureConfigured()) return 0;
    return this.sendEach(await this.repository.findForAdmins(), build);
  }

  private async sendEach<
    T extends {
      endpoint: string;
      p256dh: string;
      auth: string;
      locale: string;
    },
  >(
    subscriptions: T[],
    build: (locale: NotificationLocale, subscription: T) => PushPayload,
  ): Promise<number> {
    const results = await Promise.allSettled(
      subscriptions.map((s) => this.send(s, build(toLocale(s.locale), s))),
    );
    return results.filter((r) => r.status === 'fulfilled').length;
  }

  private async send(
    subscription: { endpoint: string; p256dh: string; auth: string },
    payload: PushPayload,
  ): Promise<void> {
    try {
      await sendNotification(
        {
          endpoint: subscription.endpoint,
          keys: { p256dh: subscription.p256dh, auth: subscription.auth },
        },
        JSON.stringify(payload),
      );
    } catch (error) {
      // 404/410: el navegador ya no tiene esa suscripción; se borra.
      const status = (error as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) {
        await this.repository.deleteByEndpoint(subscription.endpoint);
        return;
      }
      throw error;
    }
  }
}
