// Guardar los resultados de un análisis (MEJORAS-29), por HTTP y con la base de datos en memoria.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from './app.module.js';
import { configureApp } from './app.setup.js';
import { PrismaService } from './database/persistence/prisma.service.js';
import { HealthRepository } from './health/persistence/health.repository.js';
import { memoryHealthRepository } from './health/persistence/memory-health.repository.js';
import { LabResultsRepository } from './health/persistence/lab-results.repository.js';
import { memoryLabResultsRepository } from './health/persistence/memory-lab-results.repository.js';
import { UserRepository } from './auth/persistence/user.repository.js';
import { memoryUserRepository } from './auth/persistence/memory-user.repository.js';
import { ProfileRepository } from './profiles/persistence/profile.repository.js';
import { memoryProfileRepository } from './profiles/persistence/memory-profile.repository.js';
import { SettingsRepository } from './settings/persistence/settings.repository.js';
import { memorySettingsRepository } from './settings/persistence/memory-settings.repository.js';
import { MAX_CUSTOM_MEASURES } from './settings/business/custom-measures.js';
import { PushSubscriptionRepository } from './notifications/persistence/push-subscription.repository.js';
import { memoryPushSubscriptionRepository } from './notifications/persistence/memory-push-subscription.repository.js';
import { NotificationsService } from './notifications/business/notifications.service.js';
import { LoginRateLimiter } from './auth/business/login-rate-limiter.js';
import { PasskeyRepository } from './auth/persistence/passkey.repository.js';
import { memoryPasskeyRepository } from './auth/persistence/memory-passkey.repository.js';

const NAMES = ['propietaria', 'editora', 'lectora', 'ajena'] as const;
type Name = (typeof NAMES)[number];
const email = (name: Name) => `${name}@example.com`;

const hemoglobin = {
  name: 'Hemoglobina',
  unit: 'g/dL',
  decimals: 1,
  min: 1,
  max: 30,
  warning: { min: 12, max: 18 },
  danger: { min: null, max: null },
  group: 'lab',
  type: 'range',
};
const P = '/profiles/p1';
const takenAt = '2026-02-03T06:45:00.000Z';

interface Saved {
  metric: { id: string; values?: Record<string, number>; source: string };
  event: { type: string } | null;
  customMeasures: { key: string; name: string; archived: boolean }[];
}

describe('resultados de un análisis', () => {
  let app: INestApplication;
  let tokens: Record<string, string>;
  let notify: ReturnType<typeof vi.spyOn>;
  const api = () =>
    request(app.getHttpServer() as Parameters<typeof request>[0]);
  const as = (name: Name) => ({ Authorization: `Bearer ${tokens[name]}` });

  beforeEach(async () => {
    vi.stubEnv('JWT_SECRET', 'secreto-de-prueba');
    vi.stubEnv('VAPID_PRIVATE_KEY', '');
    const health = memoryHealthRepository();
    const settings = memorySettingsRepository();
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue({ $disconnect: () => Promise.resolve() })
      .overrideProvider(HealthRepository)
      .useValue(health)
      .overrideProvider(LabResultsRepository)
      .useValue(memoryLabResultsRepository(health, settings))
      .overrideProvider(UserRepository)
      .useValue(
        memoryUserRepository(
          ...NAMES.map((n) => ({
            id: n,
            email: email(n),
            password: 'secreto',
            isAdmin: false,
          })),
        ),
      )
      .overrideProvider(LoginRateLimiter)
      .useValue({ hit: () => Promise.resolve(true) })
      .overrideProvider(ProfileRepository)
      .useValue(
        memoryProfileRepository(
          [
            {
              id: 'p1',
              name: 'Uno',
              members: {
                propietaria: 'owner',
                editora: 'editor',
                lectora: 'viewer',
              },
            },
          ],
          Object.fromEntries(NAMES.map((n) => [n, { email: email(n) }])),
        ),
      )
      .overrideProvider(PasskeyRepository)
      .useValue(memoryPasskeyRepository())
      .overrideProvider(SettingsRepository)
      .useValue(settings)
      .overrideProvider(PushSubscriptionRepository)
      .useValue(memoryPushSubscriptionRepository())
      .compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();
    notify = vi.spyOn(app.get(NotificationsService), 'notifyNewMetric');

    tokens = {};
    for (const name of NAMES) {
      const res = await api()
        .post('/auth/login')
        .send({ email: email(name), password: 'secreto' })
        .expect(200);
      tokens[name] = (res.body as { access_token: string }).access_token;
    }
  });

  afterEach(async () => {
    await app?.close();
    vi.unstubAllEnvs();
  });

  const save = (body: object, name: Name = 'propietaria') =>
    api()
      .post(`${P}/lab-results`)
      .set(as(name))
      .send({ takenAt, event: true, ...body });
  const read = async (path: string) =>
    (await api().get(`${P}${path}`).set(as('propietaria')).expect(200))
      .body as Record<string, unknown>[];
  /** Todo lo que se guarda, para comprobar que un fallo no deja nada. */
  const everything = async () => ({
    metrics: await read('/metrics'),
    events: await read('/metrics/events'),
    measures: await read('/settings/measures'),
    custom: await read('/settings/custom-measures'),
  });
  const message = (res: { body: unknown }) =>
    (res.body as { message: string }).message;

  it('guarda en un registro lo de siempre y lo nuevo, crea la medida, la activa y apunta el evento', async () => {
    const res = await save({
      results: [
        { key: 'ca125', value: 14 },
        { measure: hemoglobin, value: 11.4 },
      ],
    }).expect(201);
    const { metric, event, customMeasures } = res.body as Saved;
    const [{ key }] = customMeasures;
    expect(metric).toMatchObject({
      ca125: 14,
      values: { [key]: 11.4 },
      createdAt: takenAt,
      source: 'document',
      createdById: 'propietaria',
    });
    expect(event).toMatchObject({ type: 'BLOOD_TEST', date: takenAt });

    const saved = await everything();
    expect(saved.metrics).toHaveLength(1);
    expect(saved.events).toHaveLength(1);
    expect(saved.measures).toContain(key);
    expect(saved.custom).toEqual([
      expect.objectContaining({
        name: 'Hemoglobina',
        warning: { min: 12, max: 18 },
        type: 'range',
      }),
    ]);
    expect(notify).toHaveBeenCalledTimes(1);
  });

  it('si algo no vale no guarda nada: ni medidas, ni registro, ni evento', async () => {
    const before = await everything();
    const good = { measure: hemoglobin, value: 11.4 };
    const bad: [object, string][] = [
      [{ results: [good, { key: 'custom:ffffffff', value: 1 }] }, 'INVALID'],
      [{ results: [{ measure: hemoglobin, value: 900 }] }, 'VALUE_OUT'],
      [{ results: [good, good] }, 'MEASURE_DUPLICATED'],
      [
        {
          results: [
            { key: 'ca125', value: 1 },
            { key: 'ca125', value: 2 },
          ],
        },
        'RESULT_REPEATED',
      ],
      [{ results: [good, { key: 'ca125', value: -1 }] }, 'VALUE_OUT'],
      // Estas se miden, no salen en un análisis.
      [{ results: [good, { key: 'pulse', value: 70 }] }, 'INVALID'],
      [
        {
          results: [good],
          takenAt: new Date(Date.now() + 86_400_000).toISOString(),
        },
        'DATE_IN_FUTURE',
      ],
    ];
    for (const [body, code] of bad) {
      expect(message(await save(body).expect(400))).toContain(code);
    }
    await save({ results: [] }).expect(400);
    await save({ results: [{ value: 3 }] }).expect(400);
    await save({ results: [{ key: 'ca125', value: '14' }] }).expect(400);
    // Lo que no hace falta no se admite: ni el nombre del PDF ni la línea original.
    await save({ results: [{ ...good, line: 'HEMOGLOBINA' }] }).expect(400);
    await save({ results: [good], patient: 'Alguien' }).expect(400);
    expect(await everything()).toEqual(before);
    expect(notify).not.toHaveBeenCalled();
  });

  it('reenviar el mismo no duplica nada ni vuelve a avisar', async () => {
    const body = {
      clientId: '3f2b8c1e-9d4a-4c6b-8f1a-2e7d5b9c0a11',
      results: [{ measure: hemoglobin, value: 11.4 }],
    };
    await save(body).expect(201);
    const again = await save(body).expect(201);
    expect((again.body as Saved).metric.id).toBe(body.clientId);
    const saved = await everything();
    expect(saved.metrics).toHaveLength(1);
    expect(saved.events).toHaveLength(1);
    expect(saved.custom).toHaveLength(1);
    expect(notify).toHaveBeenCalledTimes(1);
  });

  it('el evento es opcional y no se repite el mismo día', async () => {
    const results = [{ key: 'ca125', value: 14 }];
    await save({ results, event: false }).expect(201);
    expect(await read('/metrics/events')).toHaveLength(0);
    await save({ results }).expect(201);
    const second = await save({
      results,
      takenAt: '2026-02-03T19:00:00.000Z',
    }).expect(201);
    expect((second.body as Saved).event).toBeNull();
    // Las 23:30 UTC ya son del día siguiente en Madrid.
    await save({ results, takenAt: '2026-02-03T23:30:00.000Z' }).expect(201);
    expect(await read('/metrics/events')).toHaveLength(2);
  });

  it('una medida archivada se recupera con sus avisos', async () => {
    const first = await save({
      results: [{ measure: hemoglobin, value: 11.4 }],
    }).expect(201);
    const [{ key }] = (first.body as Saved).customMeasures;
    await api()
      .patch(`${P}/settings/custom-measures/${key}`)
      .set(as('propietaria'))
      .send({ archived: true })
      .expect(200);
    const again = await save({ results: [{ key, value: 12 }] }).expect(201);
    expect((again.body as Saved).customMeasures).toEqual([
      expect.objectContaining({ key, archived: false }),
    ]);
    expect(await read('/settings/measures')).toContain(key);
  });

  it('activar una de serie es cosa del propietario; crear una propia, también de un editor', async () => {
    const before = await everything();
    const glucose = { key: 'glucose', value: 92 };
    const res = await save(
      { results: [glucose, { measure: hemoglobin, value: 12 }] },
      'editora',
    ).expect(403);
    expect(message(res)).toBe('OWNER_ONLY');
    expect(await everything()).toEqual(before);

    await save(
      { results: [{ measure: hemoglobin, value: 12 }] },
      'editora',
    ).expect(201);
    await save({ results: [glucose] }).expect(201);
    expect(await read('/settings/measures')).toContain('glucose');
    // Ya activa, un editor puede apuntarla.
    await save({ results: [glucose] }, 'editora').expect(201);
  });

  it('un lector recibe 403 y un perfil ajeno, 404', async () => {
    const body = { results: [{ key: 'ca125', value: 14 }] };
    await save(body, 'lectora').expect(403);
    await save(body, 'ajena').expect(404);
    expect(await read('/metrics')).toEqual([]);
  });

  it('no deja pasar del máximo de medidas propias', async () => {
    const many = (count: number, from = 0) =>
      Array.from({ length: count }, (_, i) => ({
        measure: { ...hemoglobin, name: `Prueba ${from + i}` },
        value: 12,
      }));
    await save({ results: many(MAX_CUSTOM_MEASURES) }).expect(201);
    const res = await save({ results: many(1, 100) }).expect(400);
    expect(message(res)).toBe('MEASURE_LIMIT');
    // Las que ya tiene se siguen apuntando.
    const [{ key }] = await read('/settings/custom-measures');
    await save({ results: [{ key, value: 13 }] }).expect(201);
  });

  it('si se corrige un valor, el registro pasa a ser manual', async () => {
    const created = await save({
      results: [{ key: 'ca125', value: 14 }],
    }).expect(201);
    const res = await api()
      .patch(`${P}/metrics/${(created.body as Saved).metric.id}`)
      .set(as('propietaria'))
      .send({ ca125: 15 })
      .expect(200);
    expect(res.body).toMatchObject({ ca125: 15, source: 'manual' });
  });
});
