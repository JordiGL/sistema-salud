// Toda ruta protegida con AbilityGuard dice qué permiso pide: sin @CheckAbility el guard no
// deja pasar a nadie, y este test lo avisa antes de desplegar.
import 'reflect-metadata';
import { describe, it, expect } from 'vitest';
import { AppModule } from '../app.module.js';
import { AbilityGuard, CHECK_ABILITY } from './ability.guard.js';

type Controller = { name: string; prototype: object };
type ModuleRef = object | { module: object; imports?: ModuleRef[] };

/** Todos los de la aplicación, siguiendo los módulos: uno nuevo entra solo. */
function controllersOf(ref: ModuleRef, seen = new Set<object>()): Controller[] {
  const module = 'module' in ref ? ref.module : ref;
  if (seen.has(module)) return [];
  seen.add(module);
  const list = <T>(key: string) =>
    (Reflect.getMetadata(key, module) as T[] | undefined) ?? [];
  const imports = [
    ...list<ModuleRef>('imports'),
    ...('module' in ref ? (ref.imports ?? []) : []),
  ];
  return [
    ...list<Controller>('controllers'),
    ...imports.flatMap((child) => controllersOf(child, seen)),
  ];
}

const CONTROLLERS = controllersOf(AppModule);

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
    expect(CONTROLLERS.length).toBeGreaterThan(10);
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
