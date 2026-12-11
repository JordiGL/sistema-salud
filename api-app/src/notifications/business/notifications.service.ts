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
@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);
  private configured: boolean | null = null;

  constructor(
    private readonly repository: PushSubscriptionRepository,
    private readonly settings: SettingsService,
  ) {}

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
   * que han activado las alertas de ese perfil. El estado se calcula con el historial y
   * los umbrales del perfil: `loadAll` carga sus registros (el peso y el CA125 dependen de
   * los anteriores); solo se llama si hay alguien suscrito. Nunca lanza: un fallo aquí no
   * debe impedir guardar el registro.
   */
  async notifyNewMetric(
    profileId: string,
    metric: StatusMetric,
    loadAll: () => Promise<StatusMetric[]>,
  ): Promise<void> {
    try {
      if (!this.ensureConfigured()) return;
      const subscriptions = await this.repository.findForProfile(
        profileId,
        'alerts',
      );
      if (subscriptions.length === 0) return;

      const [all, thresholds] = await Promise.all([
        loadAll(),
        this.settings.getThresholds(profileId),
      ]);
      const statuses = computeStatuses(all, thresholds).get(metric.id);
      if (!statuses) return;
      const level = worstStatus(Object.values(statuses) as HealthStatus[]);
      if (level === 'normal') return;

      const targets = subscriptions.filter(
        (s) => level === 'danger' || s.minLevel === 'warning',
      );
      await Promise.all(
        targets.map((s) =>
          this.send(
            s,
            buildAlertMessage(metric, statuses, level, toLocale(s.locale)),
          ),
        ),
      );
    } catch (error) {
      this.logger.error(`No se pudo enviar la notificación: ${String(error)}`);
    }
  }

  /**
   * Envía un mensaje a los dispositivos de las cuentas que han activado ese aviso del
   * perfil, cada uno en su idioma. Devuelve a cuántos.
   */
  async sendToProfile(
    profileId: string,
    kind: AlertKind,
    build: (locale: NotificationLocale) => PushPayload,
  ): Promise<number> {
    if (!this.ensureConfigured()) return 0;
    return this.sendEach(
      await this.repository.findForProfile(profileId, kind),
      build,
    );
  }

  /** Envía un mensaje a los dispositivos de una cuenta. Devuelve a cuántos. */
  async sendToUser(
    userId: string,
    build: (locale: NotificationLocale) => PushPayload,
  ): Promise<number> {
    if (!this.ensureConfigured()) return 0;
    return this.sendEach(await this.repository.findForUser(userId), build);
  }

  private async sendEach(
    subscriptions: {
      endpoint: string;
      p256dh: string;
      auth: string;
      locale: string;
    }[],
    build: (locale: NotificationLocale) => PushPayload,
  ): Promise<number> {
    const results = await Promise.allSettled(
      subscriptions.map((s) => this.send(s, build(toLocale(s.locale)))),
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
