// Quién puede hacer qué, ruta por ruta (tabla de MEJORAS-15, punto 2). Es la red de
// seguridad de la migración a CASL: si alguien gana o pierde un permiso, falla su celda.
// «permitido» = pasa los permisos (la respuesta puede ser cualquiera salvo 401, 403 o 404).
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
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
import { PushSubscriptionRepository } from './notifications/persistence/push-subscription.repository.js';
import { memoryPushSubscriptionRepository } from './notifications/persistence/memory-push-subscription.repository.js';
import { DeviceRepository } from './devices/persistence/device.repository.js';
import { memoryDeviceRepository } from './devices/persistence/memory-device.repository.js';
import { BackupStateRepository } from './admin/persistence/backup-state.repository.js';
import { memoryBackupStateRepository } from './admin/persistence/memory-backup-state.repository.js';
import { LoginRateLimiter } from './auth/business/login-rate-limiter.js';
import { PasskeyRepository } from './auth/persistence/passkey.repository.js';
import { memoryPasskeyRepository } from './auth/persistence/memory-passkey.repository.js';

const account = (id: string) => ({
  id,
  email: `${id}@example.com`,
  password: 'secreto',
});
/** `ajena` no tiene acceso al perfil; `destino` es sobre quien actúan las rutas de cuentas y accesos. */
const NAMES = [
  'admin',
  'propietaria',
  'editora',
  'lectora',
  'ajena',
  'destino',
] as const;
type Actor = 'admin' | 'propietaria' | 'editora' | 'lectora' | 'ajena';

describe('permisos por ruta', () => {
  let app: INestApplication;
  const tokens: Record<string, string> = {};
  const api = () =>
    request(app.getHttpServer() as Parameters<typeof request>[0]);
  const as = (actor: string) => ({ Authorization: `Bearer ${tokens[actor]}` });

  beforeAll(async () => {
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
          ...NAMES.map((n) => ({ ...account(n), isAdmin: n === 'admin' })),
        ),
      )
      .overrideProvider(LoginRateLimiter)
      .useValue({ hit: () => Promise.resolve(true) })
      .overrideProvider(ProfileRepository)
      .useValue(
        memoryProfileRepository(
          [],
          Object.fromEntries(NAMES.map((n) => [n, account(n)])),
        ),
      )
      .overrideProvider(PasskeyRepository)
      .useValue(memoryPasskeyRepository())
      .overrideProvider(SettingsRepository)
      .useValue(settings)
      .overrideProvider(DeviceRepository)
      .useValue(memoryDeviceRepository())
      .overrideProvider(BackupStateRepository)
      .useValue(memoryBackupStateRepository())
      .overrideProvider(PushSubscriptionRepository)
      .useValue(memoryPushSubscriptionRepository())
      .compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();

    for (const name of NAMES) {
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

  /** Perfil nuevo con propietaria, editora y lectora, una medición y un evento. */
  async function freshProfile() {
    const created = await api()
      .post('/profiles')
      .set(as('propietaria'))
      .send({ name: 'Perfil' })
      .expect(201);
    const base = `/profiles/${(created.body as { id: string }).id}`;
    for (const [name, role] of [
      ['editora', 'editor'],
      ['lectora', 'viewer'],
    ]) {
      await api()
        .post(`${base}/members`)
        .set(as('propietaria'))
        .send({ email: account(name).email, role })
        .expect(201);
    }
    const metric = await api()
      .post(`${base}/metrics`)
      .set(as('propietaria'))
      .send({ pulse: 70 })
      .expect(201);
    const event = await api()
      .post(`${base}/metrics/events`)
      .set(as('propietaria'))
      .send({ type: 'CHEMOTHERAPY' })
      .expect(201);
    const template = await api()
      .post(`${base}/settings/reports`)
      .set(as('propietaria'))
      .send({ name: 'Tensión', measures: ['bloodPressure'] })
      .expect(201);
    return {
      base,
      template: (template.body as { id: string }).id,
      metric: (metric.body as { id: string }).id,
      event: (event.body as { id: string }).id,
    };
  }
  type Ctx = Awaited<ReturnType<typeof freshProfile>> & { self: string };
  type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';
  type Route = [string, Method, (c: Ctx) => string, object?];

  const MEMBERS = ['propietaria', 'editora', 'lectora'] as const;
  const WRITERS = ['propietaria', 'editora'] as const;
  const OWNER = ['propietaria'] as const;

  const PROFILE_ROUTES: [readonly Actor[], Route][] = [
    [MEMBERS, ['ver mediciones', 'get', (c) => `${c.base}/metrics`]],
    [MEMBERS, ['ver eventos', 'get', (c) => `${c.base}/metrics/events`]],
    [
      WRITERS,
      ['crear medición', 'post', (c) => `${c.base}/metrics`, { pulse: 71 }],
    ],
    [
      WRITERS,
      [
        'subir un análisis',
        'post',
        (c) => `${c.base}/lab-results`,
        {
          takenAt: '2026-02-03T06:45:00.000Z',
          event: true,
          results: [{ key: 'ca125', value: 14 }],
        },
      ],
    ],
    [
      WRITERS,
      [
        'cambiar medición',
        'patch',
        (c) => `${c.base}/metrics/${c.metric}`,
        { pulse: 72 },
      ],
    ],
    [
      WRITERS,
      ['borrar medición', 'delete', (c) => `${c.base}/metrics/${c.metric}`],
    ],
    [
      WRITERS,
      [
        'crear evento',
        'post',
        (c) => `${c.base}/metrics/events`,
        { type: 'SURGERY' },
      ],
    ],
    [
      WRITERS,
      [
        'cambiar evento',
        'patch',
        (c) => `${c.base}/metrics/events/${c.event}`,
        { notes: 'x' },
      ],
    ],
    [
      WRITERS,
      ['borrar evento', 'delete', (c) => `${c.base}/metrics/events/${c.event}`],
    ],
    [MEMBERS, ['ver umbrales', 'get', (c) => `${c.base}/settings/thresholds`]],
    [
      MEMBERS,
      [
        'ver fecha de umbrales',
        'get',
        (c) => `${c.base}/settings/thresholds/updated-at`,
      ],
    ],
    [
      WRITERS,
      ['cambiar umbrales', 'put', (c) => `${c.base}/settings/thresholds`, {}],
    ],
    [MEMBERS, ['ver medidas', 'get', (c) => `${c.base}/settings/measures`]],
    [
      OWNER,
      [
        'cambiar medidas',
        'put',
        (c) => `${c.base}/settings/measures`,
        { measures: ['pulse'] },
      ],
    ],
    [
      MEMBERS,
      ['ver plantillas de informe', 'get', (c) => `${c.base}/settings/reports`],
    ],
    [
      WRITERS,
      [
        'crear plantilla de informe',
        'post',
        (c) => `${c.base}/settings/reports`,
        { name: 'Corazón', measures: ['pulse'] },
      ],
    ],
    [
      WRITERS,
      [
        'cambiar plantilla de informe',
        'put',
        (c) => `${c.base}/settings/reports/${c.template}`,
        { name: 'Pulso', measures: ['pulse'] },
      ],
    ],
    [
      WRITERS,
      [
        'borrar plantilla de informe',
        'delete',
        (c) => `${c.base}/settings/reports/${c.template}`,
      ],
    ],
    [OWNER, ['renombrar perfil', 'patch', (c) => c.base, { name: 'Otro' }]],
    [OWNER, ['resumen de borrado', 'get', (c) => `${c.base}/deletion`]],
    [OWNER, ['borrar perfil', 'delete', (c) => c.base]],
    [MEMBERS, ['ver accesos', 'get', (c) => `${c.base}/members`]],
    [
      OWNER,
      [
        'dar acceso',
        'post',
        (c) => `${c.base}/members`,
        { email: account('destino').email, role: 'viewer' },
      ],
    ],
    [
      OWNER,
      [
        'cambiar un permiso',
        'patch',
        (c) => `${c.base}/members/editora`,
        { role: 'viewer' },
      ],
    ],
    [
      OWNER,
      [
        'quitar a otra persona',
        'delete',
        (c) => `${c.base}/members/propietaria-no`,
      ],
    ],
    [
      MEMBERS,
      ['dejar el perfil', 'delete', (c) => `${c.base}/members/${c.self}`],
    ],
    [MEMBERS, ['ver sus avisos', 'get', (c) => `${c.base}/alerts`]],
    [
      MEMBERS,
      [
        'cambiar sus avisos',
        'put',
        (c) => `${c.base}/alerts`,
        { alerts: false, reminders: false },
      ],
    ],
    [MEMBERS, ['ver recordatorio', 'get', (c) => `${c.base}/reminder`]],
    [WRITERS, ['cambiar recordatorio', 'put', (c) => `${c.base}/reminder`, {}]],
    [
      MEMBERS,
      ['probar recordatorio', 'post', (c) => `${c.base}/reminder/test`],
    ],
    [MEMBERS, ['ver bases', 'get', (c) => `${c.base}/devices`]],
    [
      MEMBERS,
      ['ver opciones de la base', 'get', (c) => `${c.base}/devices/options`],
    ],
    [
      WRITERS,
      ['añadir base', 'post', (c) => `${c.base}/devices`, { name: 'Casa' }],
    ],
    [
      WRITERS,
      [
        'cambiar opciones de la base',
        'put',
        (c) => `${c.base}/devices/options`,
        {},
      ],
    ],
  ];

  const send = (actor: Actor, [, method, path, body]: Route, ctx: Ctx) => {
    const req = api()[method](path(ctx)).set(as(actor));
    return body ? req.send(body) : req;
  };

  describe.each(
    PROFILE_ROUTES.map(
      ([allowed, route]) => [route[0], allowed, route] as const,
    ),
  )('%s', (_name, allowed, route) => {
    it.each(['propietaria', 'editora', 'lectora', 'ajena', 'admin'] as const)(
      '%s',
      async (actor) => {
        const ctx = { ...(await freshProfile()), self: actor };
        // «Quitar a otra persona»: la que se quita es siempre otra, y miembro.
        const target: Route =
          route[0] === 'quitar a otra persona'
            ? [
                route[0],
                route[1],
                (c) =>
                  `${c.base}/members/${actor === 'lectora' ? 'editora' : 'lectora'}`,
              ]
            : route;
        const { status } = await send(actor, target, ctx);
        // Sin acceso al perfil es como si no existiera, también para la administradora.
        if (actor === 'ajena' || actor === 'admin') expect(status).toBe(404);
        else if (allowed.includes(actor))
          expect([401, 403, 404]).not.toContain(status);
        else expect(status).toBe(403);
      },
    );
  });

  const ADMIN_ROUTES: Route[] = [
    ['ver cuentas', 'get', () => '/admin/users'],
    ['ver la última copia', 'get', () => '/admin/backup'],
    ['crear cuenta', 'post', () => '/admin/users', { email: 'no-es-correo' }],
    [
      'restablecer contraseña',
      'post',
      () => '/admin/users/destino/reset-password',
    ],
    [
      'cambiar cuenta',
      'patch',
      () => '/admin/users/destino',
      { disabled: false },
    ],
    [
      'cambiar módulo',
      'put',
      () => '/admin/users/destino/modules/charts',
      { enabled: true },
    ],
  ];

  describe.each(ADMIN_ROUTES.map((route) => [route[0], route] as const))(
    '%s',
    (_name, route) => {
      it.each(['admin', 'propietaria', 'ajena'] as const)(
        '%s',
        async (actor) => {
          const { status } = await send(actor, route, {} as Ctx);
          if (actor === 'admin') expect([401, 403, 404]).not.toContain(status);
          else expect(status).toBe(404);
        },
      );
    },
  );

  it('la administradora no puede desactivarse ni quitarse el permiso', async () => {
    for (const change of [{ disabled: true }, { isAdmin: false }]) {
      await api()
        .patch('/admin/users/admin')
        .set(as('admin'))
        .send(change)
        .expect(400);
    }
  });

  it('con el módulo desactivado, el permiso no basta: 403', async () => {
    const ctx = { ...(await freshProfile()), self: 'propietaria' };
    const setModule = (module: string, enabled: boolean) =>
      api()
        .put(`/admin/users/propietaria/modules/${module}`)
        .set(as('admin'))
        .send({ enabled })
        .expect(200);
    const blocked: [string, string[]][] = [
      ['thresholds', ['cambiar umbrales']],
      [
        'alerts',
        ['cambiar sus avisos', 'ver recordatorio', 'cambiar recordatorio'],
      ],
    ];
    for (const [module, names] of blocked) {
      await setModule(module, false);
      for (const name of names) {
        const route = PROFILE_ROUTES.find(([, r]) => r[0] === name)![1];
        const res = await send('propietaria', route, ctx);
        const { message } = res.body as { message: string };
        expect([name, res.status, message]).toEqual([
          name,
          403,
          'MODULE_DISABLED',
        ]);
      }
      await setModule(module, true);
    }
  });
});
