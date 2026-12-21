import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { sendNotification, setVapidDetails } from 'web-push';
import { NotificationsService } from './notifications.service.js';
import { PushSubscriptionRepository } from '../persistence/push-subscription.repository.js';
import { SettingsService } from '../../settings/business/settings.service.js';
import { DEFAULT_THRESHOLDS } from '../../settings/business/default-thresholds.js';
import { ProfilesService } from '../../profiles/business/profiles.service.js';
import {
  buildAlertMessage,
  buildReminderMessage,
} from './notification-message.js';
import { ServiceUnavailableException } from '@nestjs/common';

vi.mock('web-push', () => ({
  setVapidDetails: vi.fn(),
  sendNotification: vi.fn(),
}));

const sub = (
  endpoint: string,
  minLevel: string,
  locale = 'es',
  profileCount = 1,
) => ({
  id: endpoint,
  endpoint,
  p256dh: 'p',
  auth: 'a',
  minLevel,
  locale,
  createdAt: new Date(),
  profileCount,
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
      {
        getThresholds,
        getCustomMeasures: vi.fn().mockResolvedValue([]),
      } as unknown as SettingsService,
      {
        getName: () => Promise.resolve('Abuela'),
      } as unknown as ProfilesService,
    );
  });

  afterEach(() => vi.unstubAllEnvs());

  const notify = (metric: {
    id: string;
    pulse?: number;
    createdAt?: string;
  }) => {
    const m = { createdAt: new Date().toISOString(), ...metric };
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

  it('un registro de hace más de una semana no avisa; uno de hace unos días, sí', async () => {
    const daysAgo = (days: number) =>
      new Date(Date.now() - days * 86_400_000).toISOString();
    await notify({ id: 'm1', pulse: 130, createdAt: daysAgo(8) });
    expect(send).not.toHaveBeenCalled();
    await notify({ id: 'm2', pulse: 130, createdAt: daysAgo(5) });
    expect(send).toHaveBeenCalled();
  });

  it('un aviso solo llega a quien pidió avisos', async () => {
    await notify({ id: 'm1', pulse: 105 });
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0][0].endpoint).toBe('https://push/avisos');
  });

  it('el título lleva el nombre del perfil solo a quien tiene más de uno, y la url abre ese perfil', async () => {
    repository.findForProfile.mockResolvedValue([
      sub('https://push/uno', 'danger', 'es', 1),
      sub('https://push/varios', 'danger', 'es', 3),
    ]);
    await notify({ id: 'm1', pulse: 130 });
    const payload = (endpoint: string) =>
      JSON.parse(
        String(send.mock.calls.find((c) => c[0].endpoint === endpoint)?.[1]),
      ) as { title: string; url: string };
    expect(payload('https://push/uno')).toMatchObject({
      title: 'Alerta · Vitalai',
      url: '/es?perfil=p1',
    });
    expect(payload('https://push/varios')).toMatchObject({
      title: 'Alerta · Abuela',
      url: '/es?perfil=p1',
    });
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
    await expect(notify({ id: 'm1', pulse: 130 })).resolves.toBe(false);
  });
});

describe('buildAlertMessage', () => {
  it('las medidas de un análisis van en el idioma del dispositivo', () => {
    const measure = { key: 'custom:1', name: 'Hematòcrit', unit: '%' };
    const keys =
      'systolic diastolic pulse spo2 ca125 weight glucose hba1c temperature bodyFat muscleMass bodyWater basalMetabolism';
    const normal = Object.fromEntries(
      keys.split(' ').map((key) => [key, 'normal']),
    );
    const body = (locale: 'es' | 'ca') =>
      buildAlertMessage(
        {
          id: 'm1',
          createdAt: new Date(),
          values: { 'custom:1': 30 },
        },
        { ...normal, 'custom:1': 'warning' } as never,
        'warning',
        locale,
        { id: 'p1' },
        [measure as never],
      ).body;
    expect([body('es'), body('ca')]).toEqual([
      'Hematocrito 30 %',
      'Hematòcrit 30 %',
    ]);
  });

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
        glucose: 'normal',
        hba1c: 'normal',
        temperature: 'normal',
        bodyFat: 'normal',
        muscleMass: 'normal',
        bodyWater: 'normal',
        basalMetabolism: 'normal',
      },
      'danger',
      'ca',
      { id: 'p 1' },
    );
    expect(message).toEqual({
      title: 'Alerta · Vitalai',
      body: 'Tensió 150/95',
      url: '/ca?perfil=p%201',
      tag: 'metric-m1',
    });
  });
});

describe('buildReminderMessage', () => {
  it('lleva el nombre si se da, abre el perfil y su etiqueta es de ese perfil', () => {
    const a = buildReminderMessage(2, 'es', { id: 'a', name: 'Abuela' });
    const b = buildReminderMessage(2, 'es', { id: 'b' });
    expect(a).toMatchObject({
      title: 'Recordatorio · Abuela',
      url: '/es?perfil=a&nuevo=1',
      tag: 'reminder-a',
    });
    expect(b.title).toBe('Recordatorio · Vitalai');
    expect(b.tag).toBe('reminder-b');
  });
});
