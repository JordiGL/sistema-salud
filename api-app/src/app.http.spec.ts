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

const USER = { id: 'u1', email: 'test@example.com', password: 'secreto' };

describe('API por HTTP', () => {
  let app: INestApplication;
  let token: string;
  const api = () =>
    request(app.getHttpServer() as Parameters<typeof request>[0]);
  const auth = () => ({ Authorization: `Bearer ${token}` });

  beforeAll(async () => {
    vi.stubEnv('JWT_SECRET', 'secreto-de-prueba');
    // Sin claves VAPID: las notificaciones quedan desactivadas y no se envía nada.
    vi.stubEnv('VAPID_PRIVATE_KEY', '');

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue({
        setting: {
          findUnique: () => Promise.resolve(null),
          upsert: () => Promise.resolve({}),
        },
        $disconnect: () => Promise.resolve(),
      })
      .overrideProvider(HealthRepository)
      .useValue(memoryHealthRepository())
      .overrideProvider(UserRepository)
      .useValue(memoryUserRepository(USER))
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
    await api().get('/metrics').expect(401);
    await api().get('/metrics/events').expect(401);
    await api().get('/settings/thresholds').expect(401);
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
  });

  it('crear, leer, editar y borrar un registro', async () => {
    const created = await api()
      .post('/metrics')
      .set(auth())
      .send({ bloodPressure: '120/80', pulse: 70 })
      .expect(201);
    const id = (created.body as { id: string }).id;

    const list = await api().get('/metrics').set(auth()).expect(200);
    expect(list.body).toEqual([
      expect.objectContaining({ id, bloodPressure: '120/80', pulse: 70 }),
    ]);

    const updated = await api()
      .patch(`/metrics/${id}`)
      .set(auth())
      .send({ pulse: 75 })
      .expect(200);
    expect(updated.body).toMatchObject({ id, pulse: 75 });

    await api().delete(`/metrics/${id}`).set(auth()).expect(200);
    const after = await api().get('/metrics').set(auth()).expect(200);
    expect(after.body).toEqual([]);
  });

  it('valida los datos: tensión imposible y tipos incorrectos dan 400', async () => {
    await api()
      .post('/metrics')
      .set(auth())
      .send({ bloodPressure: '70/120' })
      .expect(400);
    await api()
      .post('/metrics')
      .set(auth())
      .send({ pulse: 'mucho' })
      .expect(400);
  });

  it('rechaza campos desconocidos y datos mal formados con 400, no con 500', async () => {
    const post = (body: object) =>
      api().post('/metrics').set(auth()).send(body);
    await post({ pulse: 70, id: 'mio' }).expect(400);
    await post({ pulse: 70, inventado: 1 }).expect(400);
    await post({ pulse: 70, createdAt: 'ayer' }).expect(400);
    await post({ pulse: 70, notes: 'x'.repeat(2001) }).expect(400);
    await post({ notes: 'solo notas' }).expect(400);
    await api()
      .post('/metrics/events')
      .set(auth())
      .send({ type: 'INVENTADO' })
      .expect(400);
    await api().post('/auth/login').send({ email: USER.email }).expect(400);
  });

  it('reenviar el mismo registro no lo duplica; el clientId solo vale al crear', async () => {
    const clientId = '3f2b8c1e-9d4a-4c6b-8f1a-2e7d5b9c0a11';
    const send = () =>
      api().post('/metrics').set(auth()).send({ pulse: 70, clientId });
    await send().expect(201);
    const again = await send().expect(201);
    expect(again.body).toMatchObject({ id: clientId, pulse: 70 });
    const list = await api().get('/metrics').set(auth()).expect(200);
    expect(list.body).toHaveLength(1);

    await api()
      .patch(`/metrics/${clientId}`)
      .set(auth())
      .send({ clientId })
      .expect(400);
    await api()
      .post('/metrics')
      .set(auth())
      .send({ pulse: 70, clientId: 'mio' })
      .expect(400);
    await api().delete(`/metrics/${clientId}`).set(auth()).expect(200);
  });

  it('al editar también se comprueba la tensión', async () => {
    const created = await api()
      .post('/metrics')
      .set(auth())
      .send({ pulse: 70 })
      .expect(201);
    const id = (created.body as { id: string }).id;
    await api()
      .patch(`/metrics/${id}`)
      .set(auth())
      .send({ bloodPressure: '70/120' })
      .expect(400);
    await api().delete(`/metrics/${id}`).set(auth()).expect(200);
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
      .get('/metrics')
      .set({ Authorization: `Bearer ${old}` })
      .expect(401);
    token = await login();
    await api().get('/metrics').set(auth()).expect(200);
  });

  it('borrar un registro que no existe da 404', async () => {
    await api().delete('/metrics/no-existe').set(auth()).expect(404);
  });

  it('crear y borrar un evento', async () => {
    const created = await api()
      .post('/metrics/events')
      .set(auth())
      .send({ type: 'CHEMOTHERAPY', date: '2026-11-20T10:00:00.000Z' })
      .expect(201);
    const id = (created.body as { id: string }).id;

    const list = await api().get('/metrics/events').set(auth()).expect(200);
    expect(list.body).toEqual([
      expect.objectContaining({ id, type: 'CHEMOTHERAPY' }),
    ]);
    await api().delete(`/metrics/events/${id}`).set(auth()).expect(200);
  });

  it('los umbrales sin guardar devuelven los de por defecto', async () => {
    const res = await api().get('/settings/thresholds').set(auth()).expect(200);
    expect(res.body).toHaveProperty('pulse');
  });
});
