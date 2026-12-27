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
import { LoginRateLimiter } from './auth/business/login-rate-limiter.js';
import { PasskeyRepository } from './auth/persistence/passkey.repository.js';
import { memoryPasskeyRepository } from './auth/persistence/memory-passkey.repository.js';

// USER es la administradora.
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
      .useValue(memoryUserRepository({ ...USER, isAdmin: true }, OTHER))
      // Aquí se entra muchas veces seguidas; el límite tiene sus propios tests.
      .overrideProvider(LoginRateLimiter)
      .useValue({ hit: () => Promise.resolve(true) })
      .overrideProvider(ProfileRepository)
      .useValue(
        memoryProfileRepository(PROFILES, {
          [USER.id]: { email: USER.email },
          [OTHER.id]: { email: OTHER.email },
        }),
      )
      .overrideProvider(PasskeyRepository)
      .useValue(memoryPasskeyRepository())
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

  it('un texto con un carácter nulo da 400: Postgres no lo admite', async () => {
    const notes = 'hola\u0000';
    await api().post(M).set(auth()).send({ pulse: 70, notes }).expect(400);
    const accents = 'Mareo, más tarde\nmejor ✓';
    const saved = await api()
      .post(M)
      .set(auth())
      .send({ pulse: 70, notes: accents })
      .expect(201);
    const { id } = saved.body as { id: string };
    await api().delete(`${M}/${id}`).set(auth()).expect(200);
  });

  it('no dice con qué está hecha', async () => {
    const res = await api().get('/profiles');
    expect(res.headers).not.toHaveProperty('x-powered-by');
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
          endpoint: 'https://fcm.googleapis.com/fcm/send/abc',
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

  it.each([
    ['https://updates.push.services.mozilla.com/wpush/v2/a', true],
    ['https://wns2-par02p.notify.windows.com/w/?token=a', true],
    ['https://web.push.apple.com/a', true],
    ['https://jmt17.google.com/fcm/send/a', true],
    ['http://fcm.googleapis.com/fcm/send/a', false],
    ['https://example.com/a', false],
    ['https://localhost/a', false],
    ['https://169.254.169.254/latest/meta-data', false],
    ['https://fcm.googleapis.com.example.com/a', false],
    ['https://fcm.googleapis.com@example.com/a', false],
    ['https://malgoogle.com/a', false],
  ])('suscripción push a %s: se acepta = %s', async (endpoint, accepted) => {
    const { status } = await api()
      .post('/notifications/subscriptions')
      .set(auth())
      .send({
        subscription: { endpoint, keys: { p256dh: 'a', auth: 'b' } },
        minLevel: 'danger',
      });
    if (accepted) expect(status).toBe(204);
    else expect(status).toBe(400);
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
      const endpoint = 'https://fcm.googleapis.com/fcm/send/de-otra';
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

  describe('cuentas (administración)', () => {
    const login = async (email: string, password: string) => {
      const res = await api()
        .post('/auth/login')
        .send({ email, password })
        .expect(200);
      return (res.body as { access_token: string }).access_token;
    };
    const bearer = (t: string) => ({ Authorization: `Bearer ${t}` });

    it('/me dice quién es la cuenta y si es administradora', async () => {
      await api()
        .get('/me')
        .set(auth())
        .expect(200)
        .expect((res) =>
          expect(res.body).toMatchObject({
            id: USER.id,
            email: USER.email,
            isAdmin: true,
            mustChangePassword: false,
            modules: [
              'alerts',
              'exports',
              'report',
              'thresholds',
              'charts',
              'devices',
            ],
          }),
        );
    });

    it('una cuenta que no es administradora no ve las rutas de administración (404)', async () => {
      await api().get('/admin/users').set(otherAuth()).expect(404);
      await api()
        .post('/admin/users')
        .set(otherAuth())
        .send({ email: 'x@example.com' })
        .expect(404);
      await api().get('/admin/users').expect(401);
    });

    it('la lista de cuentas no incluye perfiles ni datos de salud', async () => {
      const res = await api().get('/admin/users').set(auth()).expect(200);
      for (const account of res.body as Record<string, unknown>[]) {
        expect(Object.keys(account).sort()).toEqual(
          [
            'createdAt',
            'disabled',
            'email',
            'id',
            'isAdmin',
            'lastLoginAt',
            'modules',
            'mustChangePassword',
            'passkeys',
            'soleOwnerProfiles',
            'name',
          ].sort(),
        );
      }
    });

    it('ser administradora no da acceso a los perfiles de los demás', async () => {
      await api().get('/profiles/p3/metrics').set(auth()).expect(404);
      await api()
        .get('/profiles/p3/settings/thresholds')
        .set(auth())
        .expect(404);
    });

    it('cuenta nueva: contraseña temporal, cambio obligatorio y después acceso normal', async () => {
      const created = await api()
        .post('/admin/users')
        .set(auth())
        .send({ email: ' Nueva@Example.com ', name: 'Nueva' })
        .expect(201);
      const { account, temporaryPassword } = created.body as {
        account: { id: string; email: string; mustChangePassword: boolean };
        temporaryPassword: string;
      };
      expect(account).toMatchObject({
        email: 'nueva@example.com',
        mustChangePassword: true,
      });
      expect(temporaryPassword).toMatch(
        /^[a-z2-9]{4}-[a-z2-9]{4}-[a-z2-9]{4}$/,
      );

      // El correo no distingue mayúsculas: no se puede repetir.
      await api()
        .post('/admin/users')
        .set(auth())
        .send({ email: 'NUEVA@example.com' })
        .expect(409);

      const temp = await login('nueva@example.com', temporaryPassword);
      // Hasta cambiarla solo puede ver su cuenta y cambiar la contraseña.
      await api()
        .get('/profiles')
        .set(bearer(temp))
        .expect(403)
        .expect((res) =>
          expect((res.body as { message: string }).message).toBe(
            'PASSWORD_CHANGE_REQUIRED',
          ),
        );
      await api()
        .get('/me')
        .set(bearer(temp))
        .expect(200)
        .expect((res) =>
          expect(res.body).toMatchObject({ mustChangePassword: true }),
        );
      await api()
        .post('/me/password')
        .set(bearer(temp))
        .send({ currentPassword: temporaryPassword, newPassword: 'corta' })
        .expect(400);
      const changed = await api()
        .post('/me/password')
        .set(bearer(temp))
        .send({
          currentPassword: temporaryPassword,
          newPassword: 'mi-contraseña-nueva',
        })
        .expect(200);
      const fresh = (changed.body as { access_token: string }).access_token;

      // El token de antes deja de valer; con el nuevo ya entra, sin perfiles todavía.
      await api().get('/me').set(bearer(temp)).expect(401);
      await api().get('/profiles').set(bearer(fresh)).expect(200, []);
      await login('nueva@example.com', 'mi-contraseña-nueva');
    });

    it('restablecer la contraseña cierra sus sesiones y da otra temporal', async () => {
      const otherOld = await login(OTHER.email, OTHER.password);
      const res = await api()
        .post(`/admin/users/${OTHER.id}/reset-password`)
        .set(auth())
        .expect(200);
      const { temporaryPassword } = res.body as { temporaryPassword: string };
      await api().get('/me').set(bearer(otherOld)).expect(401);
      await api()
        .post('/auth/login')
        .send({ email: OTHER.email, password: OTHER.password })
        .expect(401);

      // Vuelve a dejarla como estaba para los demás tests.
      const temp = await login(OTHER.email, temporaryPassword);
      const changed = await api()
        .post('/me/password')
        .set(bearer(temp))
        .send({
          currentPassword: temporaryPassword,
          newPassword: 'secreto2-nuevo',
        })
        .expect(200);
      otherToken = (changed.body as { access_token: string }).access_token;
      OTHER.password = 'secreto2-nuevo';
    });

    it('desactivar una cuenta cierra sus sesiones y no la deja entrar; reactivarla sí', async () => {
      const before = otherToken;
      await api()
        .patch(`/admin/users/${OTHER.id}`)
        .set(auth())
        .send({ disabled: true })
        .expect(200)
        .expect((res) => expect(res.body).toMatchObject({ disabled: true }));
      await api().get('/profiles').set(bearer(before)).expect(401);
      await api()
        .post('/auth/login')
        .send({ email: OTHER.email, password: OTHER.password })
        .expect(401);

      await api()
        .patch(`/admin/users/${OTHER.id}`)
        .set(auth())
        .send({ disabled: false })
        .expect(200);
      otherToken = await login(OTHER.email, OTHER.password);
    });

    it('dar y quitar el permiso de administrador surte efecto al momento', async () => {
      await api()
        .patch(`/admin/users/${OTHER.id}`)
        .set(auth())
        .send({ isAdmin: true })
        .expect(200);
      await api().get('/admin/users').set(otherAuth()).expect(200);
      await api()
        .patch(`/admin/users/${OTHER.id}`)
        .set(auth())
        .send({ isAdmin: false })
        .expect(200);
      await api().get('/admin/users').set(otherAuth()).expect(404);
    });

    it('nadie puede desactivarse ni quitarse el permiso a sí mismo (siempre queda un administrador)', async () => {
      await api()
        .patch(`/admin/users/${USER.id}`)
        .set(auth())
        .send({ disabled: true })
        .expect(400);
      await api()
        .patch(`/admin/users/${USER.id}`)
        .set(auth())
        .send({ isAdmin: false })
        .expect(400);
      await api().get('/admin/users').set(auth()).expect(200);
    });

    describe('módulos', () => {
      const setModule = (module: string, enabled: boolean) =>
        api()
          .put(`/admin/users/${OTHER.id}/modules/${module}`)
          .set(auth())
          .send({ enabled });
      const subscribe = () =>
        api()
          .post('/notifications/subscriptions')
          .set(otherAuth())
          .send({
            subscription: {
              endpoint: 'https://fcm.googleapis.com/fcm/send/otra',
              keys: { p256dh: 'a', auth: 'b' },
            },
            minLevel: 'danger',
          });

      it('sin el módulo de umbrales se pueden leer pero no cambiar (403)', async () => {
        await setModule('thresholds', false)
          .expect(200)
          .expect((res) =>
            expect((res.body as { modules: string[] }).modules).not.toContain(
              'thresholds',
            ),
          );
        const me = await api().get('/me').set(otherAuth()).expect(200);
        expect((me.body as { modules: string[] }).modules).not.toContain(
          'thresholds',
        );
        const url = '/profiles/p3/settings/thresholds';
        const current = await api().get(url).set(otherAuth()).expect(200);
        await api()
          .put(url)
          .set(otherAuth())
          .send(current.body as object)
          .expect(403)
          .expect((res) =>
            expect((res.body as { message: string }).message).toBe(
              'MODULE_DISABLED',
            ),
          );

        // Al reactivarlo todo sigue igual.
        await setModule('thresholds', true).expect(200);
        await api()
          .put(url)
          .set(otherAuth())
          .send(current.body as object)
          .expect(200);
      });

      it('sin el módulo del informe no hay plantillas (403)', async () => {
        const url = '/profiles/p3/settings/reports';
        await setModule('report', false).expect(200);
        await api().get(url).set(otherAuth()).expect(403);
        await setModule('report', true).expect(200);
        await api().get(url).set(otherAuth()).expect(200);
      });

      it('sin el módulo de alertas no se puede suscribir, ni tocar avisos ni recordatorio', async () => {
        await setModule('alerts', false).expect(200);
        await subscribe().expect(403);
        await api()
          .put('/profiles/p3/alerts')
          .set(otherAuth())
          .send({ alerts: true, reminders: true })
          .expect(403);
        await api().get('/profiles/p3/reminder').set(otherAuth()).expect(403);
        await setModule('alerts', true).expect(200);
        await subscribe().expect(204);
      });

      it('los administradores tienen siempre todos; módulos desconocidos 404; solo administradores', async () => {
        await api()
          .put(`/admin/users/${USER.id}/modules/alerts`)
          .set(auth())
          .send({ enabled: false })
          .expect(400);
        await setModule('inventado', false).expect(404);
        await api()
          .put(`/admin/users/${OTHER.id}/modules/alerts`)
          .set(otherAuth())
          .send({ enabled: false })
          .expect(404);
      });
    });
  });

  describe('familia: perfiles compartidos', () => {
    let profileId: string;
    const base = () => `/profiles/${profileId}`;
    const members = async () =>
      (await api().get(`${base()}/members`).set(auth()).expect(200)).body as {
        userId: string;
        role: string;
      }[];

    it('crear un perfil: quien lo crea es su propietario', async () => {
      await api()
        .post('/profiles')
        .set(auth())
        .send({ name: '   ' })
        .expect(400);
      const res = await api()
        .post('/profiles')
        .set(auth())
        .send({ name: '  Abuela ' })
        .expect(201);
      profileId = (res.body as { id: string }).id;
      const list = await api().get('/profiles').set(auth()).expect(200);
      expect(list.body).toContainEqual(
        expect.objectContaining({
          id: profileId,
          name: 'Abuela',
          role: 'owner',
        }),
      );
      // Nadie más lo ve.
      await api().get(`${base()}/metrics`).set(otherAuth()).expect(404);
    });

    it('dar acceso por correo a una cuenta que existe', async () => {
      await api()
        .post(`${base()}/members`)
        .set(auth())
        .send({ email: 'nadie@example.com', role: 'viewer' })
        .expect(404)
        .expect((res) =>
          expect((res.body as { message: string }).message).toBe(
            'ACCOUNT_NOT_FOUND',
          ),
        );
      await api()
        .post(`${base()}/members`)
        .set(auth())
        .send({ email: OTHER.email.toUpperCase(), role: 'jefe' })
        .expect(400);
      await api()
        .post(`${base()}/members`)
        .set(auth())
        .send({ email: OTHER.email.toUpperCase(), role: 'viewer' })
        .expect(201);
      await api()
        .post(`${base()}/members`)
        .set(auth())
        .send({ email: OTHER.email, role: 'editor' })
        .expect(409);
      expect(await members()).toEqual([
        expect.objectContaining({ userId: USER.id, role: 'owner' }),
        expect.objectContaining({ userId: OTHER.id, role: 'viewer' }),
      ]);
      await api().get(`${base()}/metrics`).set(otherAuth()).expect(200);
    });

    it('solo el propietario gestiona los accesos y el nombre', async () => {
      // Lectora: no puede cambiar nada.
      await api()
        .patch(base())
        .set(otherAuth())
        .send({ name: 'Otro' })
        .expect(403);
      // Editora: puede registrar datos, pero no dar accesos.
      await api()
        .patch(`${base()}/members/${OTHER.id}`)
        .set(auth())
        .send({ role: 'editor' })
        .expect(200);
      await api()
        .post(`${base()}/metrics`)
        .set(otherAuth())
        .send({ pulse: 70 })
        .expect(201);
      await api()
        .post(`${base()}/members`)
        .set(otherAuth())
        .send({ email: USER.email, role: 'viewer' })
        .expect(403);
      await api()
        .delete(`${base()}/members/${USER.id}`)
        .set(otherAuth())
        .expect(403);
      await api()
        .patch(base())
        .set(auth())
        .send({ name: 'Yaya' })
        .expect(200, { id: profileId, name: 'Yaya' });
    });

    it('siempre queda un propietario', async () => {
      await api()
        .patch(`${base()}/members/${USER.id}`)
        .set(auth())
        .send({ role: 'editor' })
        .expect(400);
      await api()
        .delete(`${base()}/members/${USER.id}`)
        .set(auth())
        .expect(400);

      // Con otra propietaria, sí puede irse.
      await api()
        .patch(`${base()}/members/${OTHER.id}`)
        .set(auth())
        .send({ role: 'owner' })
        .expect(200);
      await api()
        .delete(`${base()}/members/${USER.id}`)
        .set(auth())
        .expect(204);
      await api().get(`${base()}/metrics`).set(auth()).expect(404);
    });

    it('quien tiene acceso puede dejar el perfil; al quitar un acceso deja de verlo', async () => {
      await api()
        .post(`${base()}/members`)
        .set(otherAuth())
        .send({ email: USER.email, role: 'viewer' })
        .expect(201);
      // La lectora se va sola.
      await api()
        .delete(`${base()}/members/${USER.id}`)
        .set(auth())
        .expect(204);
      await api().get(`${base()}/metrics`).set(auth()).expect(404);

      await api()
        .post(`${base()}/members`)
        .set(otherAuth())
        .send({ email: USER.email, role: 'editor' })
        .expect(201);
      await api()
        .delete(`${base()}/members/${USER.id}`)
        .set(otherAuth())
        .expect(204);
      await api().get(`${base()}/metrics`).set(auth()).expect(404);
    });
  });

  describe('quién apuntó cada registro', () => {
    it('el autor es la cuenta de la sesión, no lo que diga la petición', async () => {
      const metric = await api()
        .post('/profiles/p1/metrics')
        .set(auth())
        .send({ pulse: 70 })
        .expect(201);
      expect((metric.body as { createdById: string }).createdById).toBe(
        USER.id,
      );
      const event = await api()
        .post('/profiles/p1/metrics/events')
        .set(auth())
        .send({ type: 'CHEMOTHERAPY' })
        .expect(201);
      expect((event.body as { createdById: string }).createdById).toBe(USER.id);
      // Mandar un autor propio se rechaza.
      await api()
        .post('/profiles/p1/metrics')
        .set(auth())
        .send({ pulse: 71, createdById: OTHER.id })
        .expect(400);
    });
  });

  describe('borrar un perfil', () => {
    it('solo el propietario lo borra y después nadie lo ve', async () => {
      const created = await api()
        .post('/profiles')
        .set(auth())
        .send({ name: 'Para borrar' })
        .expect(201);
      const base = `/profiles/${(created.body as { id: string }).id}`;
      await api()
        .post(`${base}/members`)
        .set(auth())
        .send({ email: OTHER.email, role: 'editor' })
        .expect(201);

      // Un editor no ve el resumen ni puede borrar.
      await api().get(`${base}/deletion`).set(otherAuth()).expect(403);
      await api().delete(base).set(otherAuth()).expect(403);

      const summary = await api()
        .get(`${base}/deletion`)
        .set(auth())
        .expect(200);
      expect(summary.body).toEqual({
        metrics: 0,
        events: 0,
        others: [expect.any(String)],
      });

      await api().delete(base).set(auth()).expect(204);
      await api().get(`${base}/metrics`).set(auth()).expect(404);
      await api().get(`${base}/metrics`).set(otherAuth()).expect(404);
    });
  });

  describe('medidas del perfil', () => {
    const M = '/profiles/p1/settings/measures';

    it('por defecto todas; el propietario las elige y los valores desactivados se rechazan', async () => {
      const all = await api().get(M).set(auth()).expect(200);
      expect(all.body).toEqual([
        'bloodPressure',
        'pulse',
        'spo2',
        'ca125',
        'weight',
      ]);
      await api().put(M).set(auth()).send({ measures: [] }).expect(400);
      await api()
        .put(M)
        .set(auth())
        .send({ measures: ['altura'] })
        .expect(400);
      const res = await api()
        .put(M)
        .set(auth())
        .send({ measures: ['weight', 'pulse', 'pulse'] })
        .expect(200);
      expect(res.body).toEqual(['pulse', 'weight']);

      await api()
        .post('/profiles/p1/metrics')
        .set(auth())
        .send({ spo2: 97 })
        .expect(400)
        .expect((r) =>
          expect((r.body as { message: string }).message).toContain(
            'MEASURE_DISABLED',
          ),
        );
      await api()
        .post('/profiles/p1/metrics')
        .set(auth())
        .send({ pulse: 70, spo2: null })
        .expect(201);

      await api()
        .put(M)
        .set(auth())
        .send({
          measures: ['bloodPressure', 'pulse', 'spo2', 'ca125', 'weight'],
        })
        .expect(200);
    });

    it('quien solo puede ver no las cambia', async () => {
      await api().get('/profiles/p2/settings/measures').set(auth()).expect(200);
      await api()
        .put('/profiles/p2/settings/measures')
        .set(auth())
        .send({ measures: ['pulse'] })
        .expect(403);
    });
  });

  describe('opciones propias del perfil', () => {
    const O = '/profiles/p1/settings/options';

    it('se crean, se usan en un evento y, archivadas, siguen valiendo para lo ya apuntado', async () => {
      const empty = await api().get(O).set(auth()).expect(200);
      expect(empty.body).toEqual({
        event: [],
        context: [],
        location: [],
        eventColors: {},
      });

      const created = await api()
        .post(`${O}/event`)
        .set(auth())
        .send({ name: ' Mareo ', color: '#aa00cc' })
        .expect(201);
      const { id } = created.body as { id: string; name: string };
      expect(id).toMatch(/^custom:[0-9a-f]{8}$/);
      expect(created.body).toMatchObject({ name: 'Mareo', archived: false });

      await api()
        .post(`${O}/event`)
        .set(auth())
        .send({ name: 'mareo' })
        .expect(400);
      await api().post(`${O}/event`).set(auth()).send({ name: '' }).expect(400);
      await api().post(`${O}/otra`).set(auth()).send({ name: 'x' }).expect(400);
      await api()
        .post(`${O}/context`)
        .set(auth())
        .send({ name: 'Con color', color: '#000000' })
        .expect(400);

      await api().post(E).set(auth()).send({ type: id }).expect(201);
      await api()
        .post(E)
        .set(auth())
        .send({ type: 'custom:ffffffff' })
        .expect(400);

      const renamed = await api()
        .patch(`${O}/event/${id}`)
        .set(auth())
        .send({ name: 'Mareo fuerte', archived: true })
        .expect(200);
      expect(renamed.body).toMatchObject({
        name: 'Mareo fuerte',
        archived: true,
      });
      await api().post(E).set(auth()).send({ type: id }).expect(201);
      await api()
        .patch(`${O}/event/custom:ffffffff`)
        .set(auth())
        .send({ name: 'x' })
        .expect(404);
    });

    it('un tipo de serie cambia de color en claro y oscuro, y se restablece', async () => {
      const put = (type: string, body: object) =>
        api().put(`${O}/event-colors/${type}`).set(auth()).send(body);
      const colors = { light: '#AA00CC', dark: '#00ccaa' };
      const saved = await put('CHEMOTHERAPY', colors).expect(200);
      expect((saved.body as { eventColors: object }).eventColors).toEqual({
        CHEMOTHERAPY: { light: '#aa00cc', dark: '#00ccaa' },
      });
      expect(
        (
          (await api().get(O).set(auth()).expect(200)).body as {
            eventColors: object;
          }
        ).eventColors,
      ).toHaveProperty('CHEMOTHERAPY');

      // Los dos colores, bien escritos, y solo de un tipo de serie.
      await put('CHEMOTHERAPY', { light: '#aa00cc' }).expect(400);
      await put('CHEMOTHERAPY', { light: 'rojo', dark: '#000000' }).expect(400);
      await put('custom:abcd1234', colors).expect(404);

      // Un tipo propio también lleva un color para el tema oscuro.
      const own = await api()
        .post(`${O}/event`)
        .set(auth())
        .send({ name: 'Cita', color: '#112233', darkColor: '#aabbcc' })
        .expect(201);
      expect(own.body).toMatchObject({
        color: '#112233',
        darkColor: '#aabbcc',
      });

      const reset = await api()
        .delete(`${O}/event-colors/CHEMOTHERAPY`)
        .set(auth())
        .expect(200);
      expect((reset.body as { eventColors: object }).eventColors).toEqual({});
    });

    it('quien solo puede ver las lee pero no las cambia', async () => {
      await api().get('/profiles/p2/settings/options').set(auth()).expect(200);
      await api()
        .post('/profiles/p2/settings/options/event')
        .set(auth())
        .send({ name: 'Nada' })
        .expect(403);
      await api()
        .put('/profiles/p2/settings/options/event-colors/CHEMOTHERAPY')
        .set(auth())
        .send({ light: '#000000', dark: '#ffffff' })
        .expect(403);
    });
  });

  describe('plantillas de informe', () => {
    const R = '/profiles/p1/settings/reports';
    type Template = { id: string; name: string; measures: string[] };
    const add = (body: object) => api().post(R).set(auth()).send(body);
    const list = async () =>
      (await api().get(R).set(auth()).expect(200)).body as Template[];

    it('se crean, se cambian y se borran una a una, en el orden en que se crearon', async () => {
      expect(await list()).toEqual([]);

      const first = await add({
        name: '  Mi   corazón ',
        measures: ['pulse', 'bloodPressure', 'pulse'],
      }).expect(201);
      const heart = first.body as Template;
      expect(heart).toEqual({
        id: expect.stringMatching(/^[0-9a-f]{8}$/) as string,
        name: 'Mi corazón',
        measures: ['bloodPressure', 'pulse'],
      });
      const second = await add({ name: 'Azúcar', measures: ['glucose'] });
      const sugar = second.body as Template;
      expect((await list()).map((t) => t.name)).toEqual([
        'Mi corazón',
        'Azúcar',
      ]);

      await api()
        .put(`${R}/${heart.id}`)
        .set(auth())
        .send({ name: 'Pulso', measures: ['pulse'] })
        .expect(200);
      expect(await list()).toEqual([
        { id: heart.id, name: 'Pulso', measures: ['pulse'] },
        sugar,
      ]);

      await api().delete(`${R}/${heart.id}`).set(auth()).expect(204);
      await api().delete(`${R}/${heart.id}`).set(auth()).expect(404);
      await api()
        .put(`${R}/${heart.id}`)
        .set(auth())
        .send({ name: 'Otra vez', measures: ['pulse'] })
        .expect(404);
      expect(await list()).toEqual([sugar]);
      await api().delete(`${R}/${sugar.id}`).set(auth()).expect(204);
    });

    it('sin nombre, sin medidas, con una que no existe o con el nombre repetido, no', async () => {
      const { id } = (
        await add({ name: 'Peso', measures: ['weight'] }).expect(201)
      ).body as Template;
      for (const body of [
        {},
        { name: '', measures: ['pulse'] },
        { name: 'x'.repeat(41), measures: ['pulse'] },
        { name: 'Vacía', measures: [] },
        { name: 'Mala', measures: 'pulse' },
        { name: 'Mala', measures: ['pulse', 'custom:ffffffff'] },
        { name: 'PESO', measures: ['pulse'] },
      ]) {
        await add(body).expect(400);
      }
      // Guardarla con su mismo nombre sí vale.
      await api()
        .put(`${R}/${id}`)
        .set(auth())
        .send({ name: 'Peso', measures: ['weight', 'bodyFat'] })
        .expect(200);
      await api().delete(`${R}/${id}`).set(auth()).expect(204);
    });

    it('conserva una medida propia aunque se archive', async () => {
      // En otro perfil: los tests que siguen cuentan las medidas propias de este.
      const C = '/profiles/p3/settings/custom-measures';
      const R3 = '/profiles/p3/settings/reports';
      const own = await api()
        .post(C)
        .set(otherAuth())
        .send({
          name: 'Ferritina de prueba',
          unit: 'ng/mL',
          decimals: 0,
          min: 0,
          max: 1000,
          warning: { min: null, max: null },
          danger: { min: null, max: null },
          group: 'lab',
        })
        .expect(201);
      const { key } = own.body as { key: string };
      const body = { name: 'Hierro', measures: [key] };
      const { id } = (
        await api().post(R3).set(otherAuth()).send(body).expect(201)
      ).body as Template;
      await api()
        .patch(`${C}/${key}`)
        .set(otherAuth())
        .send({ archived: true })
        .expect(200);
      const saved = await api().get(R3).set(otherAuth()).expect(200);
      expect(saved.body).toEqual([{ id, ...body }]);
      await api().put(`${R3}/${id}`).set(otherAuth()).send(body).expect(200);
      await api().delete(`${R3}/${id}`).set(otherAuth()).expect(204);
    });

    it('no pasa del máximo y dos creadas a la vez se guardan las dos', async () => {
      const both = await Promise.all(
        ['A', 'B'].map((name) => add({ name, measures: ['pulse'] })),
      );
      expect(both.map((r) => r.status)).toEqual([201, 201]);
      expect(await list()).toHaveLength(2);
      for (let i = 2; i < 20; i++) {
        await add({ name: `N${i}`, measures: ['pulse'] }).expect(201);
      }
      await add({ name: 'Una más', measures: ['pulse'] }).expect(400);
      for (const { id } of await list()) {
        await api().delete(`${R}/${id}`).set(auth()).expect(204);
      }
    });
  });

  describe('medidas propias del perfil', () => {
    const C = '/profiles/p1/settings/custom-measures';
    const chol = {
      name: 'Colesterol',
      unit: 'mg/dL',
      decimals: 0,
      min: 50,
      max: 500,
      warning: { min: null, max: 200 },
      danger: { min: null, max: 240 },
      group: 'lab',
    };

    it('se crean, se activan solas, se validan, se apuntan y, archivadas, conservan sus valores', async () => {
      expect((await api().get(C).set(auth()).expect(200)).body).toEqual([]);

      await api()
        .post(C)
        .set(auth())
        .send({ ...chol, name: '' })
        .expect(400);
      await api()
        .post(C)
        .set(auth())
        .send({ ...chol, min: 600 })
        .expect(400);
      await api()
        .post(C)
        .set(auth())
        .send({ ...chol, group: 'otro' })
        .expect(400);
      await api()
        .post(C)
        .set(auth())
        .send({ ...chol, decimals: 9 })
        .expect(400);

      const created = await api().post(C).set(auth()).send(chol).expect(201);
      const { key } = created.body as { key: string };
      expect(key).toMatch(/^custom:[0-9a-f]{8}$/);
      expect(created.body).toMatchObject({ name: 'Colesterol', group: 'lab' });
      await api()
        .post(C)
        .set(auth())
        .send({ ...chol, name: 'colesterol' })
        .expect(400);

      const enabled = await api()
        .get('/profiles/p1/settings/measures')
        .set(auth())
        .expect(200);
      expect(enabled.body).toContain(key);

      const post = (values: unknown) =>
        api().post('/profiles/p1/metrics').set(auth()).send({ values });
      await post({ [key]: 10 }).expect(400);
      await post({ 'custom:ffffffff': 100 }).expect(400);
      const saved = await post({ [key]: 210 }).expect(201);
      expect(saved.body).toMatchObject({ values: { [key]: 210 } });

      const archived = await api()
        .patch(`${C}/${key}`)
        .set(auth())
        .send({ name: 'Colesterol total', archived: true })
        .expect(200);
      expect(archived.body).toMatchObject({
        name: 'Colesterol total',
        archived: true,
      });
      // Archivada ya no se apunta, pero el registro antiguo la conserva.
      await post({ [key]: 210 }).expect(400);
      const list = await api()
        .get('/profiles/p1/metrics')
        .set(auth())
        .expect(200);
      expect(JSON.stringify(list.body)).toContain(key);
      await api()
        .patch(`${C}/custom:ffffffff`)
        .set(auth())
        .send({ archived: true })
        .expect(404);
    });
  });

  describe('medidas nuevas (values)', () => {
    const M = '/profiles/p1/settings/measures';
    const five = ['bloodPressure', 'pulse', 'spo2', 'ca125', 'weight'];

    it('vienen desactivadas, se activan, se validan, se editan y se borran', async () => {
      await api()
        .post('/profiles/p1/metrics')
        .set(auth())
        .send({ values: { glucose: 100 } })
        .expect(400)
        .expect((r) =>
          expect((r.body as { message: string }).message).toContain(
            'MEASURE_DISABLED',
          ),
        );

      await api()
        .put(M)
        .set(auth())
        .send({ measures: [...five, 'glucose', 'temperature'] })
        .expect(200);

      const bad = (values: unknown) =>
        api().post('/profiles/p1/metrics').set(auth()).send({ values });
      await bad({ glucose: 5 }).expect(400);
      await bad({ glucose: 'mucho' }).expect(400);
      await bad({ colesterol: 100 }).expect(400);
      await bad({ glucose: null }).expect(400);

      const created = await api()
        .post('/profiles/p1/metrics')
        .set(auth())
        .send({ values: { glucose: 104, temperature: 36.6 } })
        .expect(201);
      const { id } = created.body as { id: string };
      expect(created.body).toMatchObject({
        values: { glucose: 104, temperature: 36.6 },
      });

      const edited = await api()
        .patch(`/profiles/p1/metrics/${id}`)
        .set(auth())
        .send({ values: { glucose: 110, temperature: null } })
        .expect(200);
      expect((edited.body as { values: unknown }).values).toEqual({
        glucose: 110,
      });

      await api()
        .patch(`/profiles/p1/metrics/${id}`)
        .set(auth())
        .send({ values: { glucose: null } })
        .expect(400);

      await api().put(M).set(auth()).send({ measures: five }).expect(200);
    });
  });

  describe('correos de los miembros', () => {
    const members = (token: string) =>
      api()
        .get('/profiles/p2/members')
        .set({ Authorization: `Bearer ${token}` })
        .expect(200);

    it('el propietario ve todos los correos', async () => {
      const res = await members(otherToken);
      expect(res.body).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ userId: 'u2', email: OTHER.email }),
          expect.objectContaining({ userId: 'u1', email: USER.email }),
        ]),
      );
    });

    it('un lector ve el suyo y, de los demás, el correo con la mitad oculta (si no tienen nombre)', async () => {
      const res = await members(token);
      const byId = Object.fromEntries(
        (res.body as { userId: string; email: string | null }[]).map((m) => [
          m.userId,
          m.email,
        ]),
      );
      expect(byId.u1).toBe(USER.email);
      expect(byId.u2).toBe('o•••@example.com');
      expect(JSON.stringify(res.body)).not.toContain(OTHER.email);
    });
  });
});
