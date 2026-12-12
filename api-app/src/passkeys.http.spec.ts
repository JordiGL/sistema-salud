// Activar la huella por HTTP (MEJORAS-16), con un sensor de mentira y sin base de datos.
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from './app.module.js';
import { configureApp } from './app.setup.js';
import { PrismaService } from './database/persistence/prisma.service.js';
import { UserRepository } from './auth/persistence/user.repository.js';
import { memoryUserRepository } from './auth/persistence/memory-user.repository.js';
import { PasskeyRepository } from './auth/persistence/passkey.repository.js';
import { memoryPasskeyRepository } from './auth/persistence/memory-passkey.repository.js';
import { LoginRateLimiter } from './auth/business/login-rate-limiter.js';
import { testAuthenticator } from './auth/testing-authenticator.js';

const account = (id: string) => ({
  id,
  email: `${id}@example.com`,
  password: 'secreto',
});

interface Options {
  challengeToken: string;
  options: { challenge: string };
}

describe('huellas por HTTP', () => {
  let app: INestApplication;
  const tokens: Record<string, string> = {};
  const api = () =>
    request(app.getHttpServer() as Parameters<typeof request>[0]);
  const as = (actor: string) => ({ Authorization: `Bearer ${tokens[actor]}` });

  beforeAll(async () => {
    vi.stubEnv('JWT_SECRET', 'secreto-de-prueba');
    vi.stubEnv('VAPID_PRIVATE_KEY', '');
    vi.stubEnv('WEBAUTHN_RP_ID', 'localhost');
    vi.stubEnv('WEBAUTHN_ORIGIN', 'http://localhost:3001');
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue({ $disconnect: () => Promise.resolve() })
      .overrideProvider(UserRepository)
      .useValue(
        memoryUserRepository(account('una'), account('otra'), {
          ...account('admin'),
          isAdmin: true,
        }),
      )
      .overrideProvider(PasskeyRepository)
      .useValue(memoryPasskeyRepository())
      .overrideProvider(LoginRateLimiter)
      .useValue({ hit: () => Promise.resolve(true) })
      .compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();

    for (const name of ['una', 'otra', 'admin']) {
      const res = await api()
        .post('/auth/login')
        .send({ email: account(name).email, password: 'secreto' })
        .expect(200);
      tokens[name] = (res.body as { access_token: string }).access_token;
    }
  });

  afterAll(async () => {
    await app?.close();
    vi.unstubAllEnvs();
  });

  const options = async (actor: string) => {
    const res = await api()
      .post('/auth/passkeys/register/options')
      .set(as(actor))
      .send({ password: 'secreto' })
      .expect(200);
    return res.body as Options;
  };

  const register = (actor: string, challengeToken: string, response: object) =>
    api()
      .post('/auth/passkeys/register')
      .set(as(actor))
      .send({ challengeToken, response, deviceName: 'Android · Chrome' });

  /** Registra un sensor nuevo en la cuenta. */
  const activate = async (actor: string) => {
    const sensor = testAuthenticator();
    const start = await options(actor);
    await register(
      actor,
      start.challengeToken,
      sensor.register(start.options.challenge),
    ).expect(201);
    return sensor;
  };

  const loginOptions = async () => {
    const res = await api().post('/auth/passkeys/login/options').expect(200);
    return res.body as Options;
  };

  const login = (challengeToken: string, response: object) =>
    api().post('/auth/passkeys/login').send({ challengeToken, response });

  it('se entra con la huella, y cada reto vale una sola vez', async () => {
    const sensor = await activate('una');
    const start = await loginOptions();
    const response = sensor.login(start.options.challenge);
    const res = await login(start.challengeToken, response).expect(200);
    const { access_token } = res.body as { access_token: string };
    const me = await api()
      .get('/me')
      .set({ Authorization: `Bearer ${access_token}` })
      .expect(200);
    expect(me.body).toMatchObject({ id: 'una' });
    // La misma respuesta otra vez no entra.
    await login(start.challengeToken, response).expect(401);
  });

  it('el contador de usos sube, y si baja no se entra (clave clonada)', async () => {
    const sensor = await activate('una');
    const enter = async (counter: number) => {
      const start = await loginOptions();
      const response = sensor.login(start.options.challenge, true, counter);
      return (await login(start.challengeToken, response)).status;
    };
    expect(await enter(1)).toBe(200);
    expect(await enter(2)).toBe(200);
    // Solo vale si se ha guardado el 2.
    expect(await enter(2)).toBe(401);
    expect(await enter(1)).toBe(401);
    expect(await enter(3)).toBe(200);
  });

  it('no se entra sin huella comprobada, con otra clave ni con un reto ajeno', async () => {
    const sensor = await activate('una');
    const start = await loginOptions();
    const { challenge } = start.options;
    await login(start.challengeToken, sensor.login(challenge, false)).expect(
      401,
    );
    await login(
      start.challengeToken,
      testAuthenticator().login(challenge),
    ).expect(401);
    // Firmado con otra clave haciéndose pasar por la registrada.
    await login(start.challengeToken, {
      ...testAuthenticator().login(challenge),
      id: sensor.credentialId,
      rawId: sensor.credentialId,
    }).expect(401);
    await login('inventado', sensor.login(challenge)).expect(401);
    // El reto de registrar no sirve para entrar.
    const registering = await options('una');
    await login(
      registering.challengeToken,
      sensor.login(registering.options.challenge),
    ).expect(401);
  });

  it('sin sesión no hay nada', async () => {
    await api().get('/auth/passkeys').expect(401);
  });

  it('sin la contraseña correcta no se puede empezar', async () => {
    await api()
      .post('/auth/passkeys/register/options')
      .set(as('una'))
      .send({ password: 'mal' })
      .expect(400);
    await api()
      .post('/auth/passkeys/register/options')
      .set(as('una'))
      .send({})
      .expect(400);
  });

  it('el reto firmado no sirve como sesión', async () => {
    const { challengeToken } = await options('una');
    await api()
      .get('/me')
      .set({ Authorization: `Bearer ${challengeToken}` })
      .expect(401);
  });

  it('registra, lista y quita; otra cuenta ni la ve ni la quita', async () => {
    const sensor = testAuthenticator();
    const start = await options('una');
    await register(
      'una',
      start.challengeToken,
      sensor.register(start.options.challenge),
    ).expect(201);

    const list = await api().get('/auth/passkeys').set(as('una')).expect(200);
    expect(list.body).toContainEqual(
      expect.objectContaining({
        id: sensor.credentialId,
        deviceName: 'Android · Chrome',
      }),
    );
    expect(JSON.stringify(list.body)).not.toContain('publicKey');

    const other = await api().get('/auth/passkeys').set(as('otra')).expect(200);
    expect(other.body).toEqual([]);
    const url = `/auth/passkeys/${sensor.credentialId}`;
    await api().delete(url).set(as('otra')).expect(404);
    await api().delete(url).set(as('una')).expect(204);
    await api().delete(url).set(as('una')).expect(404);
  });

  it('no vale el reto de otra cuenta, ni sin comprobar la huella', async () => {
    const sensor = testAuthenticator();
    const mine = await options('una');
    const response = sensor.register(mine.options.challenge);
    await register('otra', mine.challengeToken, response).expect(400);
    await register(
      'una',
      mine.challengeToken,
      sensor.register(mine.options.challenge, false),
    ).expect(400);
    await register('una', 'inventado', response).expect(400);
  });

  it('no vale una respuesta de otra web', async () => {
    const sensor = testAuthenticator('localhost', 'https://otra.example.com');
    const start = await options('una');
    await register(
      'una',
      start.challengeToken,
      sensor.register(start.options.challenge),
    ).expect(400);
  });

  // Al final: cierra las sesiones de las cuentas que usan los demás.
  it('restablecer la contraseña o desactivar la cuenta borra sus huellas', async () => {
    const enter = async (sensor: ReturnType<typeof testAuthenticator>) => {
      const start = await loginOptions();
      return login(start.challengeToken, sensor.login(start.options.challenge));
    };
    const first = await activate('otra');
    const accounts = async () => {
      const res = await api().get('/admin/users').set(as('admin')).expect(200);
      return res.body as { id: string; passkeys: number }[];
    };
    expect((await accounts()).find((a) => a.id === 'otra')?.passkeys).toBe(1);

    await api()
      .patch('/admin/users/otra')
      .set(as('admin'))
      .send({ disabled: true })
      .expect(200);
    expect((await enter(first)).status).toBe(401);
    expect((await accounts()).find((a) => a.id === 'otra')?.passkeys).toBe(0);

    const second = await activate('una');
    await api()
      .post('/admin/users/una/reset-password')
      .set(as('admin'))
      .expect(200);
    expect((await enter(second)).status).toBe(401);
    expect((await accounts()).find((a) => a.id === 'una')?.passkeys).toBe(0);
  });
});
