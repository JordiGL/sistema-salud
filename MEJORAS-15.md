# Mejoras — decimoquinta revisión: permisos con CASL

Objetivo: reunir en un solo sitio **quién puede hacer qué** en la API y en la web, con la librería [CASL](https://casl.js.org) (`@casl/ability`, licencia MIT), sin cambiar lo que puede hacer nadie.

Hoy las reglas funcionan y están probadas, pero repartidas en muchos sitios. Esta revisión **no añade permisos nuevos**: deja la base preparada para los que vendrán (permisos por tipo de dato, médicos, la base en casa de MEJORAS-11) y hace que la web y la API no puedan contradecirse.

**Cada cosa por separado** (decidido el 12/12/2026):
- **Permisos** (quién puede hacer qué según su rol, o ser administrador): CASL.
- **Módulos** (qué partes de la app tiene activadas cada cuenta): como ahora, `ModuleGuard` en la API y `useHasModule` en la web. CASL no sabe nada de ellos.

Una petición tiene que pasar las dos comprobaciones: tener el módulo **y** tener permiso.

Va **antes que MEJORAS-11**: la base en casa será un nuevo tipo de actor (envía mediciones, no lee nada), y es más fácil añadirlo como una regla más que como otro guard.

---

## 1. Dónde están hoy las reglas

**API**
- `ProfileAccessGuard`: sin acceso al perfil, 404. El lector no puede cambiar nada (por método HTTP: todo lo que no es GET es escritura), salvo en las rutas con `@ViewerCanWrite` (sus propios avisos y dejar el perfil).
- `assertOwner` en `ProfilesService` (6 usos): renombrar, dar y quitar accesos, cambiar permisos, ver el resumen de borrado y borrar el perfil. Quitar un acceso es la excepción: cualquiera puede quitarse a sí mismo.
- `SettingsController`: cambiar las medidas comprueba `role === 'owner'` a mano.
- `ModuleGuard` + `@RequireModule`: alertas (4 rutas) y umbrales (1 ruta).
- `AdminGuard`: todas las rutas `/admin`, con 404 si no es administrador.
- `AccountsService`: el administrador no puede desactivarse ni quitarse el permiso a sí mismo.

**Web** (solo oculta botones; quien decide es la API)
- `useCanEdit()` en 4 componentes, `profile.role === 'owner'` en `FamilySettings` (3) y `MembersDialog`, `canEdit` en `Dashboard`.
- `useHasModule()` en `Sidebar`, `ExportButtons`, `SettingsScreen`.
- `me.isAdmin` en `AccountSettings`.
- La lista de módulos está **copiada a mano** en `web-app/src/components/modules-provider.tsx` y `api-app/src/auth/business/modules.ts`.

**Problemas.**
- Para saber qué puede hacer un editor hay que leer cinco ficheros.
- La regla del lector se deduce del método HTTP: una ruta nueva de escritura que olvide `@ViewerCanWrite` o lo ponga de más cambia el permiso sin que se note.
- La web repite las reglas a su manera; si la API cambia una, la web puede seguir mostrando un botón que luego da 403.

## 2. Las reglas, en una sola función

**Propuesta.** Un fichero `permissions/abilities.ts` con la definición completa, en lenguaje de CASL (acción + sujeto):

| Sujeto | Lector | Editor | Propietario |
|---|---|---|---|
| `Metric`, `Event` (mediciones y eventos) | leer | leer, crear, cambiar, borrar | igual que editor |
| `Thresholds` (umbrales) | leer | leer, cambiar | igual que editor |
| `Measures` (medidas del perfil) | leer | leer | leer, cambiar |
| `Profile` (nombre, borrarlo) | leer | leer | leer, cambiar, borrar |
| `Member` (accesos) | leer; borrar **el suyo** | leer; borrar el suyo | todo |
| `ProfileAlerts` (sus avisos de ese perfil) | leer, cambiar | leer, cambiar | leer, cambiar |
| `Reminder` (recordatorio del perfil) | leer, probar | leer, cambiar, probar | igual que editor |

| Sujeto | Administrador | Resto |
|---|---|---|
| `Account` (cuentas) | todo, salvo desactivarse o quitarse el permiso **a sí mismo** | nada |

Los módulos no salen en esta tabla: se comprueban aparte (arriba).

- Las condiciones con datos («el suyo», «a sí mismo») usan las condiciones de CASL: `can('delete', 'Member', { userId: account.id })`.
- **Se quedan en el servicio** las reglas que no son permisos sino coherencia de los datos: un perfil siempre tiene al menos un propietario (`LAST_OWNER`), un administrador no se queda solo, el filtro por perfil de cada consulta.

**Tests.** Una tabla: cada fila es (cuenta, rol, acción, sujeto) → sí/no, y cubre todas las celdas de arriba. Si alguien cambia una regla, el test dice exactamente qué celda.

## 3. La API decide con esa función

**Propuesta.**
- `AbilityGuard` sustituye a `ProfileAccessGuard` y `AdminGuard`. `ModuleGuard` y `@RequireModule` **se quedan como están**:
  1. Lee la cuenta (y, en las rutas `/profiles/:profileId/...`, su rol en ese perfil).
  2. **Sin acceso al perfil: 404**, como ahora (no delata qué perfiles existen). Lo mismo en `/admin` para quien no es administrador.
  3. Con acceso pero sin permiso: 403. El 403 `MODULE_DISABLED` lo sigue dando `ModuleGuard`.
  4. Deja el `ability` en la petición para los servicios.
- Cada ruta dice lo que hace: `@CheckAbility('create', 'Metric')`, `@CheckAbility('delete', 'Profile')`. **Desaparecen** `@ViewerCanWrite` y la deducción por método HTTP: una ruta sin `@CheckAbility` no arranca (lo comprueba un test que recorre las rutas).
- Las condiciones con datos (quitarse a sí mismo, el administrador sobre sí mismo) se comprueban en el servicio con `ability.can('delete', subject('Member', { userId }))`, en lugar de `assertOwner` y los `if` actuales.
- El rol se sigue leyendo de la base de datos en cada petición (como ahora): quitar un permiso tiene efecto inmediato, sin esperar a que caduque la sesión.

**Tests.** Todos los tests HTTP actuales pasan **sin cambios** (es la garantía de que nadie gana ni pierde permisos). Además, el test que recorre las rutas.

## 4. La web usa las mismas reglas

**Propuesta.**
- `AbilityProvider` crea el `ability` con la cuenta (`/me`: si es administrador) y el perfil abierto (su rol), con la **misma** `defineAbility` que la API.
- `@casl/react` da `useAbility()` y `<Can>`:
  - `useCanEdit()` → `can('create', 'Metric')`.
  - `profile.role === 'owner'` → `can('update', 'Profile')`, `can('manage', 'Member')`.
  - `me.isAdmin` → `can('manage', 'Account')`.
- `useCanEdit` desaparece. `useHasModule` y `ModulesProvider` **se quedan**: un botón que depende de las dos cosas comprueba las dos.
- Para el resto de perfiles de la lista (Ajustes → Perfiles), un `ability` por perfil con su rol.

**Al implementarlo** (12/12/2026) no hicieron falta ni `AbilityProvider` ni `@casl/react`: el perfil abierto ya está en su contexto, así que basta un gancho (`components/profiles/use-ability.ts`: `useAbility()` y `abilityFor(role)`). Una dependencia menos.

**Tests.** Los unitarios y e2e actuales pasan sin cambios. Unitario del provider: un lector no ve el formulario, el propietario ve «Borrar el perfil».

## 5. Una sola copia de las reglas para las dos apps

**Problema.** La web y la API son proyectos separados (cada uno con su `package.json` y su proyecto en Vercel), sin paquete compartido. Para que usen la misma `defineAbility` hay que compartir el fichero.

**Propuesta** (ver la decisión 1). `abilities.ts` vive en la API y la web tiene una **copia exacta**, generada por un script (`npm run sync:permissions` en la web). Un test de la web falla si la copia no es idéntica, y la CI lo ejecuta. El fichero no importa nada de NestJS ni de React, solo `@casl/ability`.

## 6. Documentación

- `README.md`: cómo añadir un permiso nuevo (una fila en la tabla, una regla en `defineAbility`, el decorador en la ruta).
- `PRIVACIDAD.md`: la tabla de permisos, en lenguaje llano, sustituye a la lista actual de qué ve cada uno.

---

## Decisiones

1. **Cómo compartir las reglas entre la web y la API.** → **Elegida la A** (12/12/2026).
   - **A:** copia generada en la web con un test que exige que sea idéntica. No cambia cómo se construyen ni se despliegan las apps.
   - B: un paquete compartido (`packages/permissions`) con workspaces de npm. Más limpio, pero cambia la instalación, la CI y la configuración de los dos proyectos de Vercel.
2. **Los módulos, ¿dentro de CASL?** → **Elegida la B** (12/12/2026).
   - A: sí, como reglas `cannot`. Un solo sitio para todo lo que limita a una cuenta.
   - **B:** mantener `ModuleGuard` aparte y usar CASL solo para los permisos, para que se vea claro qué hace cada cosa.

## Fases

Ordenadas para que la red de seguridad vaya primero. Ninguna necesita migración de base de datos.

1. ✅ **Tabla de permisos actual como test** (antes de tocar nada): un test HTTP por celda de la tabla del punto 2, contra el código de hoy. Es lo que garantiza que la migración no cambia nada.
2. ✅ **`defineAbility` y sus tests** (punto 2), en la API, sin usarla todavía.
3. ✅ **La API con `AbilityGuard`** (punto 3): ruta a ruta, quitando `ProfileAccessGuard`, `AdminGuard`, `@ViewerCanWrite` y `assertOwner`.
4. ✅ **La copia para la web** (punto 5, según la decisión 1).
5. ✅ **La web con `AbilityProvider`** (punto 4).
6. ✅ **Documentación** (punto 6).
