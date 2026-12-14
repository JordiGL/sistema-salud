// Toda ruta protegida con AbilityGuard dice qué permiso pide: sin @CheckAbility el guard no
// deja pasar a nadie, y este test lo avisa antes de desplegar.
import 'reflect-metadata';
import { describe, it, expect } from 'vitest';
import { DevicesController } from '../devices/presentation/devices.controller.js';
import { AdminController } from '../admin/presentation/admin.controller.js';
import { HealthController } from '../health/presentation/health.controller.js';
import {
  NotificationsController,
  ProfileReminderController,
} from '../notifications/presentation/notifications.controller.js';
import { ProfilesController } from '../profiles/presentation/profiles.controller.js';
import { SettingsController } from '../settings/presentation/settings.controller.js';
import { AbilityGuard, CHECK_ABILITY } from './ability.guard.js';

const CONTROLLERS = [
  AdminController,
  DevicesController,
  HealthController,
  NotificationsController,
  ProfileReminderController,
  ProfilesController,
  SettingsController,
];

const guards = (target: object): unknown[] =>
  (Reflect.getMetadata('__guards__', target) as unknown[] | undefined) ?? [];

/** Rutas (método con @Get, @Post…) con su controlador. */
const ROUTES = CONTROLLERS.flatMap((controller) =>
  Object.getOwnPropertyNames(controller.prototype)
    .filter((name) => name !== 'constructor')
    .map((name) => ({
      name: `${controller.name}.${name}`,
      handler: (controller.prototype as unknown as Record<string, object>)[
        name
      ],
      controller,
    }))
    .filter(({ handler }) => Reflect.hasMetadata('path', handler)),
);

const guarded = ROUTES.filter(({ controller, handler }) =>
  [...guards(controller), ...guards(handler)].includes(AbilityGuard),
);

describe('rutas protegidas', () => {
  it('se encuentran las rutas', () => {
    expect(guarded.length).toBeGreaterThan(25);
  });

  it.each(guarded)('$name declara su permiso', ({ handler }) => {
    expect(Reflect.getMetadata(CHECK_ABILITY, handler)).toBeDefined();
  });

  it('las rutas de un perfil o de cuentas están todas protegidas', () => {
    const open = ROUTES.filter((route) => !guarded.includes(route))
      .filter(({ controller, handler }) => {
        const path = [controller, handler]
          .map((t) => String(Reflect.getMetadata('path', t)))
          .join('/');
        return path.includes(':profileId') || path.startsWith('admin');
      })
      .map((route) => route.name);
    expect(open).toEqual([]);
  });
});
