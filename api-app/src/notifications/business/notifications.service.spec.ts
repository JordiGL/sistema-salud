import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { sendNotification, setVapidDetails } from 'web-push';
import { NotificationsService } from './notifications.service.js';
import { PushSubscriptionRepository } from '../persistence/push-subscription.repository.js';
import { SettingsService } from '../../settings/business/settings.service.js';
import { DEFAULT_THRESHOLDS } from '../../settings/business/default-thresholds.js';
import { buildAlertMessage } from './notification-message.js';
import { ServiceUnavailableException } from '@nestjs/common';

vi.mock('web-push', () => ({
  setVapidDetails: vi.fn(),
  sendNotification: vi.fn(),
}));

const sub = (endpoint: string, minLevel: string, locale = 'es') => ({
  id: endpoint,
  endpoint,
  p256dh: 'p',
  auth: 'a',
  minLevel,
  locale,
  createdAt: new Date(),
});

describe('NotificationsService.notifyNewMetric', () => {
  const send = vi.mocked(sendNotification);
  let repository: {
    findForProfile: ReturnType<typeof vi.fn>;
    deleteByEndpoint: ReturnType<typeof vi.fn>;
  };
  let service: NotificationsService;
  let getThresholds: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.stubEnv('VAPID_PUBLIC_KEY', 'pub');
    vi.stubEnv('VAPID_PRIVATE_KEY', 'priv');
    vi.stubEnv('VAPID_SUBJECT', 'mailto:test@example.com');
    send.mockReset().mockResolvedValue({} as never);
    getThresholds = vi.fn().mockResolvedValue(DEFAULT_THRESHOLDS);
    repository = {
      findForProfile: vi
        .fn()
        .mockResolvedValue([
          sub('https://push/solo-alertas', 'danger'),
          sub('https://push/avisos', 'warning', 'ca'),
        ]),
      deleteByEndpoint: vi.fn(),
    };
    service = new NotificationsService(
      repository as unknown as PushSubscriptionRepository,
      { getThresholds } as unknown as SettingsService,
    );
  });

  afterEach(() => vi.unstubAllEnvs());

  const notify = (metric: {
    id: string;
    pulse?: number;
    createdAt?: string;
  }) => {
    const m = { createdAt: '2026-11-28T10:00:00Z', ...metric };
    return service.notifyNewMetric('p1', m, () => Promise.resolve([m]));
  };

  it('una alerta llega a todos los dispositivos', async () => {
    await notify({ id: 'm1', pulse: 130 });
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('avisa a quien activó las alertas del perfil, con los umbrales del perfil', async () => {
    await notify({ id: 'm1', pulse: 130 });
    expect(repository.findForProfile).toHaveBeenCalledWith('p1', 'alerts');
    expect(getThresholds).toHaveBeenCalledWith('p1');
  });

  it('un aviso solo llega a quien pidió avisos', async () => {
    await notify({ id: 'm1', pulse: 105 });
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0][0].endpoint).toBe('https://push/avisos');
  });

  it('un valor normal no notifica', async () => {
    await notify({ id: 'm1', pulse: 70 });
    expect(send).not.toHaveBeenCalled();
  });

  it('borra las suscripciones caducadas (410)', async () => {
    send.mockRejectedValueOnce({ statusCode: 410 });
    await notify({ id: 'm1', pulse: 130 });
    expect(repository.deleteByEndpoint).toHaveBeenCalledWith(
      'https://push/solo-alertas',
    );
  });

  it('sin claves VAPID no hace nada', async () => {
    vi.stubEnv('VAPID_PRIVATE_KEY', '');
    await notify({ id: 'm1', pulse: 130 });
    expect(repository.findForProfile).not.toHaveBeenCalled();
  });

  it('con claves VAPID inválidas falla siempre, no solo la primera vez, y dice el motivo', () => {
    vi.mocked(setVapidDetails).mockImplementationOnce(() => {
      throw new Error('Vapid subject is not a valid URL');
    });
    for (let i = 0; i < 2; i++) {
      expect(() => service.getPublicKey()).toThrow(ServiceUnavailableException);
    }
    expect(() => service.getPublicKey()).toThrow(
      /Vapid subject is not a valid URL/,
    );
  });

  it('ignora espacios y saltos de línea alrededor de las claves', () => {
    vi.stubEnv('VAPID_PUBLIC_KEY', '  pub\n');
    expect(service.getPublicKey()).toEqual({ publicKey: 'pub' });
  });

  it('nunca lanza aunque falle el envío', async () => {
    send.mockRejectedValue(new Error('sin red'));
    await expect(notify({ id: 'm1', pulse: 130 })).resolves.toBeUndefined();
  });
});

describe('buildAlertMessage', () => {
  it('lista solo las medidas fuera de rango, en el idioma pedido', () => {
    const message = buildAlertMessage(
      {
        id: 'm1',
        createdAt: '2026-11-28',
        bloodPressure: '150/95',
        pulse: 70,
      },
      {
        systolic: 'danger',
        diastolic: 'warning',
        pulse: 'normal',
        spo2: 'normal',
        ca125: 'normal',
        weight: 'normal',
      },
      'danger',
      'ca',
    );
    expect(message).toEqual({
      title: 'Alerta · Vital.ai',
      body: 'Tensió 150/95',
      url: '/ca',
      tag: 'metric-m1',
    });
  });
});
