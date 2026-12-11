// Test HTTP de la API entera (módulos, guards, validación y filtros de errores reales)
// con la base de datos sustituida por una en memoria: no necesita Supabase.
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from './app.module.js';
import { configureApp } from './app.setup.js';
import { PrismaService } from './database/persistence/prisma.service.js';
import { HealthRepository } from './health/persistence/health.repository.js';
import { memoryHealthRepository } from './health/persistence/memory-health.repository.js';
import { UserRepository } from './auth/persistence/user.repository.js';
import { memoryUserRepository } from './auth/persistence/memory-user.repository.js';
import { ProfileRepository } from './profiles/persistence/profile.repository.js';
import {
  memoryProfileRepository,
  type MemoryProfile,
} from './profiles/persistence/memory-profile.repository.js';
import { SettingsRepository } from './settings/persistence/settings.repository.js';
import { memorySettingsRepository } from './settings/persistence/memory-settings.repository.js';
import { PushSubscriptionRepository } from './notifications/persistence/push-subscription.repository.js';
import { memoryPushSubscriptionRepository } from './notifications/persistence/memory-push-subscription.repository.js';

const USER = { id: 'u1', email: 'test@example.com', password: 'secreto' };
const OTHER = { id: 'u2', email: 'otra@example.com', password: 'secreto2' };

// p1: solo de USER. p2: de OTHER, USER lo puede leer. p3: solo de OTHER.
const PROFILES: MemoryProfile[] = [
  { id: 'p1', name: 'Uno', members: { u1: 'owner' } },
  { id: 'p2', name: 'Dos', members: { u2: 'owner', u1: 'viewer' } },
  { id: 'p3', name: 'Tres', members: { u2: 'owner' } },
];
const M = '/profiles/p1/metrics';
const E = '/profiles/p1/metrics/events';
const T = '/profiles/p1/settings/thresholds';

describe('API por HTTP', () => {
  let app: INestApplication;
  let token: string;
  let otherToken: string;
  const push = memoryPushSubscriptionRepository();
  const api = () =>
    request(app.getHttpServer() as Parameters<typeof request>[0]);
  const auth = () => ({ Authorization: `Bearer ${token}` });
  const otherAuth = () => ({ Authorization: `Bearer ${otherToken}` });

  beforeAll(async () => {
    vi.stubEnv('JWT_SECRET', 'secreto-de-prueba');
    // Sin claves VAPID: las notificaciones quedan desactivadas y no se envía nada.
    vi.stubEnv('VAPID_PRIVATE_KEY', '');

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue({ $disconnect: () => Promise.resolve() })
      .overrideProvider(HealthRepository)
      .useValue(memoryHealthRepository())
      .overrideProvider(UserRepository)
      .useValue(memoryUserRepository(USER, OTHER))
      .overrideProvider(ProfileRepository)
      .useValue(memoryProfileRepository(PROFILES))
      .overrideProvider(SettingsRepository)
      .useValue(memorySettingsRepository())
      .overrideProvider(PushSubscriptionRepository)
      .useValue(push)
      .compile();

    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
    vi.unstubAllEnvs();
  });

  it('sin sesión no se pueden leer los datos', async () => {
    await api().get(M).expect(401);
    await api().get(E).expect(401);
    await api().get(T).expect(401);
    await api().get('/profiles').expect(401);
  });

  it('login: contraseña incorrecta 401, correcta devuelve un token', async () => {
    await api()
      .post('/auth/login')
      .send({ email: USER.email, password: 'mala' })
      .expect(401);

    const res = await api()
      .post('/auth/login')
      .send({ email: USER.email, password: USER.password })
      .expect(200);
    token = (res.body as { access_token: string }).access_token;
    expect(token).toEqual(expect.any(String));

    const other = await api()
      .post('/auth/login')
      .send({ email: OTHER.email, password: OTHER.password })
      .expect(200);
    otherToken = (other.body as { access_token: string }).access_token;
  });

  it('crear, leer, editar y borrar un registro', async () => {
    const created = await api()
      .post(M)
      .set(auth())
      .send({ bloodPressure: '120/80', pulse: 70 })
      .expect(201);
    const id = (created.body as { id: string }).id;

    const list = await api().get(M).set(auth()).expect(200);
    expect(list.body).toEqual([
      expect.objectContaining({ id, bloodPressure: '120/80', pulse: 70 }),
    ]);

    const updated = await api()
      .patch(`${M}/${id}`)
      .set(auth())
      .send({ pulse: 75 })
      .expect(200);
    expect(updated.body).toMatchObject({ id, pulse: 75 });

    await api().delete(`${M}/${id}`).set(auth()).expect(200);
    const after = await api().get(M).set(auth()).expect(200);
    expect(after.body).toEqual([]);
  });

  it('valida los datos: tensión imposible y tipos incorrectos dan 400', async () => {
    await api()
      .post(M)
      .set(auth())
      .send({ bloodPressure: '70/120' })
      .expect(400);
    await api().post(M).set(auth()).send({ pulse: 'mucho' }).expect(400);
  });

  it('rechaza campos desconocidos y datos mal formados con 400, no con 500', async () => {
    const post = (body: object) => api().post(M).set(auth()).send(body);
    await post({ pulse: 70, id: 'mio' }).expect(400);
    await post({ pulse: 70, inventado: 1 }).expect(400);
    await post({ pulse: 70, createdAt: 'ayer' }).expect(400);
    await post({ pulse: 70, notes: 'x'.repeat(2001) }).expect(400);
    await post({ notes: 'solo notas' }).expect(400);
    await api().post(E).set(auth()).send({ type: 'INVENTADO' }).expect(400);
    await api().post('/auth/login').send({ email: USER.email }).expect(400);
  });

  it('reenviar el mismo registro no lo duplica; el clientId solo vale al crear', async () => {
    const clientId = '3f2b8c1e-9d4a-4c6b-8f1a-2e7d5b9c0a11';
    const send = () => api().post(M).set(auth()).send({ pulse: 70, clientId });
    await send().expect(201);
    const again = await send().expect(201);
    expect(again.body).toMatchObject({ id: clientId, pulse: 70 });
    const list = await api().get(M).set(auth()).expect(200);
    expect(list.body).toHaveLength(1);

    await api()
      .patch(`${M}/${clientId}`)
      .set(auth())
      .send({ clientId })
      .expect(400);
    await api()
      .post(M)
      .set(auth())
      .send({ pulse: 70, clientId: 'mio' })
      .expect(400);
    await api().delete(`${M}/${clientId}`).set(auth()).expect(200);
  });

  it('al editar también se comprueba la tensión', async () => {
    const created = await api()
      .post(M)
      .set(auth())
      .send({ pulse: 70 })
      .expect(201);
    const id = (created.body as { id: string }).id;
    await api()
      .patch(`${M}/${id}`)
      .set(auth())
      .send({ bloodPressure: '70/120' })
      .expect(400);
    await api().delete(`${M}/${id}`).set(auth()).expect(200);
  });

  it('acepta la suscripción push tal y como la da el navegador (con expirationTime)', async () => {
    await api()
      .post('/notifications/subscriptions')
      .set(auth())
      .send({
        subscription: {
          endpoint: 'https://push.example.com/abc',
          expirationTime: null,
          keys: { p256dh: 'a', auth: 'b' },
        },
        minLevel: 'danger',
        locale: 'es',
      })
      .expect((res) => {
        expect(res.status).not.toBe(400);
      });
  });

  it('al cerrar sesión el token anterior deja de valer, y se puede volver a entrar', async () => {
    const login = async () => {
      const res = await api()
        .post('/auth/login')
        .send({ email: USER.email, password: USER.password })
        .expect(200);
      return (res.body as { access_token: string }).access_token;
    };
    const old = token;
    await api().post('/auth/logout').set(auth()).expect(204);
    await api()
      .get(M)
      .set({ Authorization: `Bearer ${old}` })
      .expect(401);
    token = await login();
    await api().get(M).set(auth()).expect(200);
  });

  it('borrar un registro que no existe da 404', async () => {
    await api().delete(`${M}/no-existe`).set(auth()).expect(404);
  });

  it('crear y borrar un evento', async () => {
    const created = await api()
      .post(E)
      .set(auth())
      .send({ type: 'CHEMOTHERAPY', date: '2026-11-20T10:00:00.000Z' })
      .expect(201);
    const id = (created.body as { id: string }).id;

    const list = await api().get(E).set(auth()).expect(200);
    expect(list.body).toEqual([
      expect.objectContaining({ id, type: 'CHEMOTHERAPY' }),
    ]);
    await api().delete(`${E}/${id}`).set(auth()).expect(200);
  });

  it('los umbrales sin guardar devuelven los de por defecto', async () => {
    const res = await api().get(T).set(auth()).expect(200);
    expect(res.body).toHaveProperty('pulse');
  });

  describe('perfiles', () => {
    it('cada cuenta ve solo sus perfiles, con su permiso', async () => {
      const res = await api().get('/profiles').set(auth()).expect(200);
      expect(res.body).toEqual([
        expect.objectContaining({ id: 'p1', role: 'owner', alerts: false }),
        expect.objectContaining({ id: 'p2', role: 'viewer' }),
      ]);
      const other = await api().get('/profiles').set(otherAuth()).expect(200);
      expect((other.body as { id: string }[]).map((p) => p.id)).toEqual([
        'p2',
        'p3',
      ]);
    });

    it('sin acceso al perfil todas las rutas responden 404, como si no existiera', async () => {
      const base = '/profiles/p3';
      const routes: [string, string][] = [
        ['get', `${base}/metrics`],
        ['post', `${base}/metrics`],
        ['patch', `${base}/metrics/x`],
        ['delete', `${base}/metrics/x`],
        ['get', `${base}/metrics/events`],
        ['post', `${base}/metrics/events`],
        ['patch', `${base}/metrics/events/x`],
        ['delete', `${base}/metrics/events/x`],
        ['get', `${base}/settings/thresholds`],
        ['get', `${base}/settings/thresholds/updated-at`],
        ['put', `${base}/settings/thresholds`],
        ['get', `${base}/reminder`],
        ['put', `${base}/reminder`],
        ['post', `${base}/reminder/test`],
        ['get', `${base}/alerts`],
        ['put', `${base}/alerts`],
      ];
      for (const [method, url] of routes) {
        const call = api()[method as 'get'](url).set(auth());
        const res = await call.send({ pulse: 70 });
        expect([url, method, res.status]).toEqual([url, method, 404]);
      }
      // Un perfil que no existe responde igual.
      await api().get('/profiles/no-existe/metrics').set(auth()).expect(404);
    });

    it('no se pueden leer, editar ni borrar registros de otro perfil por su id', async () => {
      const created = await api()
        .post('/profiles/p3/metrics')
        .set(otherAuth())
        .send({ pulse: 88 })
        .expect(201);
      const id = (created.body as { id: string }).id;
      const event = await api()
        .post('/profiles/p3/metrics/events')
        .set(otherAuth())
        .send({ type: 'OTHER' })
        .expect(201);
      const eventId = (event.body as { id: string }).id;

      // Con la ruta de un perfil propio, el id de otro perfil no existe.
      await api().get(M).set(auth()).expect(200, []);
      await api()
        .patch(`${M}/${id}`)
        .set(auth())
        .send({ pulse: 1 })
        .expect(404);
      await api().delete(`${M}/${id}`).set(auth()).expect(404);
      await api()
        .patch(`${E}/${eventId}`)
        .set(auth())
        .send({ notes: 'x' })
        .expect(404);
      await api().delete(`${E}/${eventId}`).set(auth()).expect(404);

      // El registro sigue intacto en su perfil.
      const list = await api()
        .get('/profiles/p3/metrics')
        .set(otherAuth())
        .expect(200);
      expect(list.body).toEqual([expect.objectContaining({ id, pulse: 88 })]);
    });

    it('un clientId que ya existe en otro perfil se rechaza (409), sin devolver el otro registro', async () => {
      const clientId = '7a1c2d3e-4f50-4a6b-8c7d-9e0f1a2b3c4d';
      await api()
        .post('/profiles/p3/metrics')
        .set(otherAuth())
        .send({ pulse: 90, clientId })
        .expect(201);
      const res = await api()
        .post(M)
        .set(auth())
        .send({ pulse: 70, clientId })
        .expect(409);
      expect(JSON.stringify(res.body)).not.toContain('90');
    });

    it('el lector puede consultar pero no cambiar nada (403)', async () => {
      const base = '/profiles/p2';
      await api().get(`${base}/metrics`).set(auth()).expect(200);
      await api().get(`${base}/metrics/events`).set(auth()).expect(200);
      await api().get(`${base}/settings/thresholds`).set(auth()).expect(200);
      await api().get(`${base}/reminder`).set(auth()).expect(200);
      await api()
        .post(`${base}/metrics`)
        .set(auth())
        .send({ pulse: 70 })
        .expect(403);
      await api().delete(`${base}/metrics/x`).set(auth()).expect(403);
      await api()
        .post(`${base}/metrics/events`)
        .set(auth())
        .send({ type: 'OTHER' })
        .expect(403);
      await api()
        .put(`${base}/settings/thresholds`)
        .set(auth())
        .send({})
        .expect(403);
      await api()
        .put(`${base}/reminder`)
        .set(auth())
        .send({ enabled: true, everyDays: 1, hour: 20, minute: 0 })
        .expect(403);
    });

    it('el lector sí puede elegir sus propios avisos del perfil', async () => {
      await api()
        .put('/profiles/p2/alerts')
        .set(auth())
        .send({ alerts: true, reminders: false })
        .expect(200, { alerts: true, reminders: false });
      await api()
        .get('/profiles/p2/alerts')
        .set(auth())
        .expect(200, { alerts: true, reminders: false });
      // Son de cada cuenta: la dueña sigue sin avisos.
      await api()
        .get('/profiles/p2/alerts')
        .set(otherAuth())
        .expect(200, { alerts: false, reminders: false });
      await api()
        .put('/profiles/p2/alerts')
        .set(auth())
        .send({ alerts: 'sí' })
        .expect(400);
    });

    it('los umbrales y el recordatorio son de cada perfil', async () => {
      const custom = await api().get(T).set(auth()).expect(200);
      const thresholds = custom.body as { pulse: { warning: { max: number } } };
      thresholds.pulse.warning.max -= 1;
      await api().put(T).set(auth()).send(thresholds).expect(200);
      await api().get(T).set(auth()).expect(200, thresholds);

      const others = await api()
        .get('/profiles/p3/settings/thresholds')
        .set(otherAuth())
        .expect(200);
      expect(others.body).not.toEqual(thresholds);

      const reminder = { enabled: true, everyDays: 2, hour: 9, minute: 30 };
      await api()
        .put('/profiles/p1/reminder')
        .set(auth())
        .send(reminder)
        .expect(200);
      await api()
        .get('/profiles/p1/reminder')
        .set(auth())
        .expect(200, reminder);
      const otherReminder = await api()
        .get('/profiles/p3/reminder')
        .set(otherAuth())
        .expect(200);
      expect(otherReminder.body).toMatchObject({ enabled: false });
    });

    it('cada cuenta solo puede quitar sus propios dispositivos', async () => {
      const endpoint = 'https://push.example.com/de-otra';
      await api()
        .post('/notifications/subscriptions')
        .set(otherAuth())
        .send({
          subscription: { endpoint, keys: { p256dh: 'a', auth: 'b' } },
          minLevel: 'danger',
        })
        .expect(204);
      await api()
        .delete('/notifications/subscriptions')
        .set(auth())
        .send({ endpoint })
        .expect(204);
      expect(await push.findForUser(OTHER.id)).toEqual([
        expect.objectContaining({ endpoint }),
      ]);
      await api()
        .delete('/notifications/subscriptions')
        .set(otherAuth())
        .send({ endpoint })
        .expect(204);
      expect(await push.findForUser(OTHER.id)).toEqual([]);
    });
  });
});
