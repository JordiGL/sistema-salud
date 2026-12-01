// Test HTTP de la API entera (módulos, guards, validación y filtros de errores reales)
// con la base de datos sustituida por una en memoria: no necesita Supabase.
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { hashSync } from 'bcrypt';
import { AppModule } from './app.module.js';
import { configureApp } from './app.setup.js';
import { PrismaService } from './database/persistence/prisma.service.js';
import { SupabaseRepository } from './health/persistence/supabase.repository.js';
import { Prisma } from './generated/prisma/client.js';

const USER = { id: 'u1', email: 'test@example.com', password: 'secreto' };

type Row = { id: string; createdAt: Date; [key: string]: unknown };

/** Repositorio en memoria con el mismo comportamiento que el de Prisma. */
function memoryRepository() {
  const metrics: Row[] = [];
  const events: Row[] = [];
  let nextId = 1;
  const notFound = () =>
    new Prisma.PrismaClientKnownRequestError('No existe', {
      code: 'P2025',
      clientVersion: 'test',
    });
  const find = (rows: Row[], id: string) => {
    const row = rows.find((r) => r.id === id);
    if (!row) throw notFound();
    return row;
  };
  const remove = (rows: Row[], id: string) => {
    const row = find(rows, id);
    rows.splice(rows.indexOf(row), 1);
    return row;
  };

  return {
    findUserByEmail: (email: string) =>
      Promise.resolve(
        email === USER.email
          ? {
              id: USER.id,
              email: USER.email,
              password: hashSync(USER.password, 4),
              createdAt: new Date(),
            }
          : null,
      ),
    createMetric: (data: Record<string, unknown>) => {
      const row: Row = {
        id: `m${nextId++}`,
        ...data,
        createdAt: data.createdAt
          ? new Date(data.createdAt as string)
          : new Date(),
      };
      metrics.push(row);
      return Promise.resolve(row);
    },
    findAllMetrics: () =>
      Promise.resolve([...metrics].sort((a, b) => +b.createdAt - +a.createdAt)),
    updateMetric: (id: string, data: Record<string, unknown>) =>
      Promise.resolve(Object.assign(find(metrics, id), data)),
    deleteMetric: (id: string) => Promise.resolve(remove(metrics, id)),
    createEvent: (data: Record<string, unknown>) => {
      const row: Row = { id: `e${nextId++}`, createdAt: new Date(), ...data };
      events.push(row);
      return Promise.resolve(row);
    },
    findAllEvents: () => Promise.resolve([...events]),
    updateEvent: (id: string, data: Record<string, unknown>) =>
      Promise.resolve(Object.assign(find(events, id), data)),
    deleteEvent: (id: string) => Promise.resolve(remove(events, id)),
  };
}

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
      .overrideProvider(SupabaseRepository)
      .useValue(memoryRepository())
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
