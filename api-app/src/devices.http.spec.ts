import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { AppModule } from './app.module.js';
import { configureApp } from './app.setup.js';
import { PrismaService } from './database/persistence/prisma.service.js';
import { HealthRepository } from './health/persistence/health.repository.js';
import { memoryHealthRepository } from './health/persistence/memory-health.repository.js';
import { UserRepository } from './auth/persistence/user.repository.js';
import { memoryUserRepository } from './auth/persistence/memory-user.repository.js';
import { ProfileRepository } from './profiles/persistence/profile.repository.js';
import { memoryProfileRepository } from './profiles/persistence/memory-profile.repository.js';
import { SettingsRepository } from './settings/persistence/settings.repository.js';
import { memorySettingsRepository } from './settings/persistence/memory-settings.repository.js';
import { PushSubscriptionRepository } from './notifications/persistence/push-subscription.repository.js';
import { memoryPushSubscriptionRepository } from './notifications/persistence/memory-push-subscription.repository.js';
import { LoginRateLimiter } from './auth/business/login-rate-limiter.js';
import { DeviceRepository } from './devices/persistence/device.repository.js';
import { memoryDeviceRepository } from './devices/persistence/memory-device.repository.js';

const account = { id: 'ana', email: 'ana@example.com', password: 'secreto' };

describe('bases en casa', () => {
  let app: INestApplication;
  let session: { Authorization: string };
  let base: string;
  const devices = memoryDeviceRepository();
  const api = () =>
    request(app.getHttpServer() as Parameters<typeof request>[0]);

  beforeAll(async () => {
    vi.stubEnv('JWT_SECRET', 'secreto-de-prueba');
    vi.stubEnv('VAPID_PRIVATE_KEY', '');
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue({ $disconnect: () => Promise.resolve() })
      .overrideProvider(HealthRepository)
      .useValue(memoryHealthRepository())
      .overrideProvider(UserRepository)
      .useValue(memoryUserRepository(account))
      .overrideProvider(LoginRateLimiter)
      .useValue({ hit: () => Promise.resolve(true) })
      .overrideProvider(ProfileRepository)
      .useValue(memoryProfileRepository([], { ana: account }))
      .overrideProvider(SettingsRepository)
      .useValue(memorySettingsRepository())
      .overrideProvider(PushSubscriptionRepository)
      .useValue(memoryPushSubscriptionRepository())
      .overrideProvider(DeviceRepository)
      .useValue(devices)
      .compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();

    const login = await api()
      .post('/auth/login')
      .send({ email: account.email, password: account.password })
      .expect(200);
    session = {
      Authorization: `Bearer ${(login.body as { access_token: string }).access_token}`,
    };
    const profile = await api()
      .post('/profiles')
      .set(session)
      .send({ name: 'Casa' })
      .expect(201);
    base = `/profiles/${(profile.body as { id: string }).id}`;
  });

  afterAll(async () => {
    await app?.close();
    vi.unstubAllEnvs();
  });

  let created = 0;
  /** Da de alta una base y devuelve su id y la cabecera con su token. Cada una, con otro nombre: no se repiten. */
  async function newDevice(name = `Salón ${++created}`) {
    const res = await api()
      .post(`${base}/devices`)
      .set(session)
      .send({ name })
      .expect(201);
    const { device, token } = res.body as {
      device: { id: string; name: string };
      token: string;
    };
    return { ...device, token, auth: { Authorization: `Bearer ${token}` } };
  }
  const measurement = (extra: object = {}) => ({
    clientId: randomUUID(),
    createdAt: new Date().toISOString(),
    pulse: 72,
    sourceName: 'H6M 123',
    ...extra,
  });
  const send = (auth: { Authorization: string }, measurements: object[]) =>
    api().post('/devices/metrics').set(auth).send({ measurements });

  it('el token solo se ve al crearla y no se guarda en claro', async () => {
    const device = await newDevice(' Salón ');
    expect(device.name).toBe('Salón');
    expect(device.token).toMatch(/^vtl_.{43}$/);
    const list = await api().get(`${base}/devices`).set(session).expect(200);
    expect(JSON.stringify(list.body)).not.toContain('token');
    expect(JSON.stringify(devices.rows)).not.toContain(device.token);
  });

  it('un nombre que ya tiene otra base se rechaza', async () => {
    const { name, id } = await newDevice();
    const other = await newDevice();
    for (const request of [
      api().post(`${base}/devices/pairings`),
      api().patch(`${base}/devices/${other.id}`),
    ]) {
      const res = await request.set(session).send({ name }).expect(409);
      expect((res.body as { message: string }).message).toBe('NAME_IN_USE');
    }
    await api()
      .patch(`${base}/devices/${id}`)
      .set(session)
      .send({ name })
      .expect((res) => expect(res.ok).toBe(true));
  });

  it('el token de una base solo sirve para las rutas de las bases', async () => {
    const { auth } = await newDevice();
    await api().get(`${base}/metrics`).set(auth).expect(401);
    await api().get('/devices/config').set(session).expect(401);
    await api().get('/devices/config').expect(401);
  });

  it('guarda las mediciones como de la base, sin duplicar al reenviar', async () => {
    const { auth } = await newDevice();
    const one = measurement();
    for (let i = 0; i < 2; i++) {
      const res = await send(auth, [one]).expect(200);
      expect(res.body).toEqual({ accepted: [one.clientId], rejected: [] });
    }
    const metrics = await api().get(`${base}/metrics`).set(session).expect(200);
    const saved = (metrics.body as { id: string }[]).filter(
      (m) => m.id === one.clientId,
    );
    expect(saved).toEqual([
      expect.objectContaining({
        pulse: 72,
        source: 'device',
        sourceName: 'H6M 123',
      }),
    ]);
  });

  it('dos bases con la misma banda no duplican el historial, pero los avisos sí se guardan', async () => {
    const home = await newDevice();
    const phone = await newDevice();
    const at = (minutesAgo: number) =>
      new Date(Date.now() - minutesAgo * 60_000).toISOString();
    const read = (minutesAgo: number, extra: object = {}) =>
      measurement({
        createdAt: at(minutesAgo),
        sourceName: 'TICKR 1',
        continuous: true,
        ...extra,
      });
    const saved = async () =>
      (
        (await api().get(`${base}/metrics`).set(session).expect(200)).body as {
          sourceName: string;
        }[]
      ).filter((m) => m.sourceName === 'TICKR 1').length;

    await send(home.auth, [read(3)]).expect(200);
    const repeated = read(1);
    // Se da por recibida, para que el móvil la quite de su cola.
    expect((await send(phone.auth, [repeated]).expect(200)).body).toEqual({
      accepted: [repeated.clientId],
      rejected: [],
    });
    expect(await saved()).toBe(1);
    await send(phone.auth, [read(0, { alert: true })]).expect(200);
    expect(await saved()).toBe(2);
    // Y al revés: lo que ya tiene la otra tampoco se repite.
    await send(home.auth, [read(2)]).expect(200);
    expect(await saved()).toBe(2);
  });

  it('rechaza una a una las que no se guardarán nunca, sin tirar el lote', async () => {
    const { auth } = await newDevice();
    const good = measurement();
    const later = new Date(Date.now() + 3_600_000).toISOString();
    const res = await send(auth, [
      measurement({ pulse: 400 }),
      measurement({ createdAt: '2020-01-01T00:00:00Z' }),
      measurement({ createdAt: later }),
      measurement({ pulse: undefined }),
      measurement({ notes: 'no permitido' }),
      good,
    ]).expect(200);
    const body = res.body as {
      accepted: string[];
      rejected: { reason: string }[];
    };
    expect(body.accepted).toEqual([good.clientId]);
    expect(body.rejected.map((r) => r.reason)).toEqual([
      'INVALID: pulse',
      'TOO_OLD',
      'FUTURE_DATE',
      'NO_VALUES',
      'INVALID: notes',
    ]);
  });

  it('un lote vacío o de más de 100 se rechaza entero', async () => {
    const { auth } = await newDevice();
    await send(auth, []).expect(400);
    await send(
      auth,
      Array.from({ length: 101 }, () => measurement()),
    ).expect(400);
  });

  it('revocada, su token deja de valer y desaparece de la lista', async () => {
    const { id, auth } = await newDevice();
    await api().delete(`${base}/devices/${id}`).set(session).expect(204);
    await send(auth, [measurement()]).expect(401);
    const list = await api().get(`${base}/devices`).set(session).expect(200);
    expect((list.body as { id: string }[]).map((d) => d.id)).not.toContain(id);
    await api().delete(`${base}/devices/${id}`).set(session).expect(404);
  });

  it('la base recibe umbrales, medidas y las opciones elegidas', async () => {
    const { auth } = await newDevice();
    const options = {
      historyMinutes: 30,
      sustainedMinutes: 3,
      alertPauseMinutes: 60,
      offlineNotify: true,
    };
    const save = (body: object) =>
      api().put(`${base}/devices/options`).set(session).send(body);
    await save(options).expect(200);
    await save({ ...options, historyMinutes: 1 }).expect(400);
    const res = await api().get('/devices/config').set(auth).expect(200);
    expect(res.body).toMatchObject({ options });
    expect(res.body).toHaveProperty('thresholds');
    expect(res.body).toHaveProperty('measures');
  });

  it('el latido guarda la última lectura y la batería', async () => {
    const { id, auth } = await newDevice();
    await api()
      .post('/devices/heartbeat')
      .set(auth)
      .send({ battery: 80, lastReadingAt: new Date().toISOString() })
      .expect(200);
    const row = devices.rows.find((d) => d.id === id)!;
    expect(row.battery).toBe(80);
    expect(row.lastSeenAt).not.toBeNull();
    expect(row.lastReadingAt).not.toBeNull();
  });

  it('la base dice la contraseña de su red, y solo vale con su forma', async () => {
    const { id, auth } = await newDevice();
    const say = (networkPassword: string) =>
      api()
        .post('/devices/heartbeat')
        .set(auth)
        .send({ software: { version: '0.1.3', networkPassword } });
    await say('corta').expect(400);
    await say('abcdefghjkmi').expect(400);
    await say('abcdefghjkmn').expect(200);
    const list = await api().get(`${base}/devices`).set(session).expect(200);
    expect(
      (list.body as { id: string }[]).find((d) => d.id === id),
    ).toMatchObject({ wifiCode: 'abcdefghjkmn' });
  });

  it('la web pide cambiar la wifi y la base lo recibe en su configuración', async () => {
    const { id, auth } = await newDevice();
    await api().post(`${base}/devices/nueva/wifi`).set(session).expect(404);
    await api().post(`${base}/devices/${id}/wifi`).set(session).expect(200);
    const config = await api().get('/devices/config').set(auth).expect(200);
    const received = config.body as { wifiRequest: string; wifiCode: string };
    expect(received.wifiRequest).toBeTruthy();
    const list = await api().get(`${base}/devices`).set(session).expect(200);
    const device = (list.body as { id: string; wifiCode: string }[]).find(
      (d) => d.id === id,
    )!;
    expect(device.wifiCode).toMatch(/^[0-9A-F]{6}$/);
    expect(received.wifiCode).toBe(device.wifiCode);
  });

  it('una base nueva se da de alta con un código de un solo uso, sin copiar el token', async () => {
    await api()
      .post(`${base}/devices/pairings`)
      .send({ name: 'Cocina' })
      .expect(401);
    await api()
      .post(`${base}/devices/pairings`)
      .set(session)
      .send({})
      .expect(400);
    const asked = (
      await api()
        .post(`${base}/devices/pairings`)
        .set(session)
        .send({ name: ' Cocina ' })
        .expect(200)
    ).body as { code: string; expiresAt: string };
    expect(asked.code).toMatch(/^[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}$/);
    expect(Date.parse(asked.expiresAt)).toBeGreaterThan(Date.now());
    // Solo se guarda su hash.
    expect(JSON.stringify(devices.pairings)).not.toContain(
      asked.code.replace('-', ''),
    );

    // Un código inventado, corto o con otra forma, no vale (y no dice por qué).
    for (const code of ['ZZZZ-ZZZZ', '12', '']) {
      const bad = await api().post('/devices/pair').send({ code });
      expect([400]).toContain(bad.status);
    }

    // Sin guiones ni mayúsculas, como se escriba, canjea el token una vez.
    const paired = await api()
      .post('/devices/pair')
      .send({ code: asked.code.toLowerCase().replace('-', ' ') })
      .expect(200);
    const { token } = paired.body as { token: string };
    expect(token).toMatch(/^vtl_/);
    await api().post('/devices/pair').send({ code: asked.code }).expect(400);

    // La base ya existe, con el nombre pedido, y el token vale.
    const list = await api().get(`${base}/devices`).set(session).expect(200);
    expect(
      (list.body as { name: string }[]).some((d) => d.name === 'Cocina'),
    ).toBe(true);
    await api()
      .get('/devices/config')
      .set({ Authorization: `Bearer ${token}` })
      .expect(200);
  });

  it('una base que ya existe se vuelve a enlazar: cambia el token y conserva lo demás', async () => {
    const { id, auth } = await newDevice();
    await api()
      .post(`${base}/devices/${id}/peripherals`)
      .set(session)
      .send({ name: 'TICKR 1' })
      .expect(204);
    const find = async () =>
      (
        (await api().get(`${base}/devices`).set(session).expect(200)).body as {
          id: string;
          name: string;
          peripherals: { name: string }[];
          linkId: string;
        }[]
      ).filter((d) => d.id === id);
    const [before] = await find();
    const total = devices.rows.length;

    await api().post(`${base}/devices/${id}/pairings`).expect(401);
    await api().post(`${base}/devices/otra/pairings`).set(session).expect(404);
    const { code } = (
      await api()
        .post(`${base}/devices/${id}/pairings`)
        .set(session)
        .expect(200)
    ).body as { code: string };
    // Pedir el código no corta nada: la anterior sigue hasta que se canjea.
    await api().get('/devices/config').set(auth).expect(200);

    const { token } = (
      await api().post('/devices/pair').send({ code }).expect(200)
    ).body as { token: string };
    await api().get('/devices/config').set(auth).expect(401);
    await api()
      .get('/devices/config')
      .set({ Authorization: `Bearer ${token}` })
      .expect(200);
    await api().post('/devices/pair').send({ code }).expect(400);

    expect(devices.rows).toHaveLength(total);
    const [after] = await find();
    expect(after.name).toBe(before.name);
    expect(after.peripherals).toEqual(before.peripherals);
    expect(after.peripherals[0].name).toBe('TICKR 1');
  });

  it('el código de una base que se ha quitado mientras tanto no vale', async () => {
    const { id } = await newDevice();
    const { code } = (
      await api()
        .post(`${base}/devices/${id}/pairings`)
        .set(session)
        .expect(200)
    ).body as { code: string };
    await api().delete(`${base}/devices/${id}`).set(session).expect(204);
    const total = devices.rows.length;
    await api().post('/devices/pair').send({ code }).expect(400);
    expect(devices.rows).toHaveLength(total);
  });

  it('un código caducado no se puede canjear', async () => {
    const asked = (
      await api()
        .post(`${base}/devices/pairings`)
        .set(session)
        .send({ name: 'Sótano' })
        .expect(200)
    ).body as { code: string };
    for (const row of devices.pairings)
      row.expiresAt = new Date(Date.now() - 1);
    await api().post('/devices/pair').send({ code: asked.code }).expect(400);
  });

  it('la web pide actualizar o reiniciar; la base lo recibe una vez y cuenta cómo fue', async () => {
    const { id, auth } = await newDevice();
    await api().post(`${base}/devices/nueva/update`).set(session).expect(404);
    await api().post(`${base}/devices/${id}/restart`).expect(401);

    const asked = (
      await api().post(`${base}/devices/${id}/update`).set(session).expect(200)
    ).body as { kind: string; at: string; expiresAt: string };
    expect(asked.kind).toBe('update');

    // Sin atender, sale en la web como pendiente y la base la recibe en su configuración.
    const listed = async () =>
      (
        (await api().get(`${base}/devices`).set(session).expect(200)).body as {
          id: string;
          command: { kind: string } | null;
          software: { version: string; last: { ok: boolean } | null } | null;
        }[]
      ).find((d) => d.id === id)!;
    expect((await listed()).command?.kind).toBe('update');
    const config = await api().get('/devices/config').set(auth).expect(200);
    expect(config.body).toMatchObject({
      command: { kind: 'update', at: asked.at },
    });

    // La base cuenta su versión y cómo salió: la orden deja de pedirse.
    const software = {
      version: 'abc1234',
      available: 'def5678',
      last: { kind: 'update', at: asked.at, ok: true, version: 'def5678' },
    };
    await api()
      .post('/devices/heartbeat')
      .set(auth)
      .send({ software })
      .expect(200);
    expect(
      ((await api().get('/devices/config').set(auth)).body as { command: null })
        .command,
    ).toBeNull();
    const device = await listed();
    expect(device.command).toBeNull();
    expect(device.software).toMatchObject({
      version: 'abc1234',
      available: 'def5678',
      last: { ok: true },
    });

    // El móvil y la ESP32 dicen qué son, y no se admite otra plataforma.
    for (const platform of ['android', 'esp32']) {
      await api()
        .post('/devices/heartbeat')
        .set(auth)
        .send({ software: { platform, version: '0.2' } })
        .expect(200);
      expect((await listed()).software).toMatchObject({ platform });
    }
    await api()
      .post('/devices/heartbeat')
      .set(auth)
      .send({ software: { platform: 'ios' } })
      .expect(400);

    // Una orden nueva vuelve a pedirse, y los datos mal formados se rechazan.
    await api().post(`${base}/devices/${id}/restart`).set(session).expect(200);
    expect((await listed()).command?.kind).toBe('restart');
    await api()
      .post('/devices/heartbeat')
      .set(auth)
      .send({ software: { last: { kind: 'apagar', at: 'x', ok: true } } })
      .expect(400);
  });

  it('la actualización automática empieza apagada, se enciende desde la web y la base lo sabe', async () => {
    const { id, auth } = await newDevice();
    const url = `${base}/devices/${id}/auto-update`;
    const flag = async () =>
      (
        (await api().get(`${base}/devices`).set(session).expect(200)).body as {
          id: string;
          autoUpdate: boolean;
        }[]
      ).find((d) => d.id === id)!.autoUpdate;
    const received = async () =>
      (
        (await api().get('/devices/config').set(auth).expect(200)).body as {
          autoUpdate: boolean;
        }
      ).autoUpdate;
    expect([await flag(), await received()]).toEqual([false, false]);

    await api()
      .put(`${base}/devices/nueva/auto-update`)
      .set(session)
      .send({ enabled: true })
      .expect(404);
    await api().put(url).send({ enabled: true }).expect(401);
    await api().put(url).set(session).send({ enabled: 'si' }).expect(400);
    await api().put(url).set(session).send({ enabled: true }).expect(204);
    expect([await flag(), await received()]).toEqual([true, true]);
    await api().put(url).set(session).send({ enabled: false }).expect(204);
    expect([await flag(), await received()]).toEqual([false, false]);
  });

  it('la base cuenta qué aparatos ve y en la web se añaden, pausan y quitan', async () => {
    const { id, auth } = await newDevice();
    const band = { type: 'heart', address: 'AA:BB', name: 'TICKR 1' };
    const heartbeat = (nearby: object[]) =>
      api().post('/devices/heartbeat').set(auth).send({ nearby });
    await heartbeat([{ ...band, extra: 1 }]).expect(400);
    await heartbeat([{ ...band, type: 'nevera' }]).expect(400);
    await heartbeat([band]).expect(200);

    const url = `${base}/devices/${id}/peripherals`;
    const add = (body: object) => api().post(url).set(session).send(body);
    await add({}).expect(400);
    await add({ address: 'CC:DD' }).expect(400);
    await add({ address: 'AA:BB' }).expect(204);
    await add({ address: 'AA:BB' }).expect(204);
    await add({ name: 'Omron' }).expect(204);

    const list = async () =>
      (
        (await api().get(`${base}/devices`).set(session).expect(200)).body as {
          id: string;
          peripherals: { id: string; name: string; paused: boolean }[];
        }[]
      ).find((d) => d.id === id)!.peripherals;
    const [first, second] = await list();
    expect([first, second]).toEqual([
      expect.objectContaining({ ...band, paused: false }),
      expect.objectContaining({ type: null, address: '', name: 'Omron' }),
    ]);

    await api()
      .put(`${url}/${second.id}/pause`)
      .set(session)
      .send({ paused: true })
      .expect(204);
    expect((await list()).map((p) => p.paused)).toEqual([false, true]);
    await api().delete(`${url}/${first.id}`).set(session).expect(204);
    await api().delete(`${url}/${first.id}`).set(session).expect(404);
    expect((await list()).map((p) => p.name)).toEqual(['Omron']);
  });
});
