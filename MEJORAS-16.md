# Mejoras — decimosexta revisión: entrar con la huella

Objetivo: en el móvil, **entrar con la huella** (o la cara) en lugar de escribir la contraseña, y **pedirla otra vez al abrir la app** aunque la sesión siga abierta, para que quien coja el móvil desbloqueado no vea los datos de salud.

Se hace con **passkeys** (el estándar WebAuthn), que funcionan en Chrome de Android y en Safari de iPhone, también con la app instalada. En iPhone es Face ID o Touch ID; en el ordenador, Windows Hello o el sensor del portátil si lo tiene.

**La huella nunca sale del móvil.** El sistema del móvil la comprueba y solo responde «es esta persona» firmando con una clave que tampoco sale del dispositivo. El servidor guarda la **clave pública**, que no sirve para entrar aunque alguien la robe.

La huella es **opcional**, siempre:
- Nadie está obligado a activarla. Sin ella, la app funciona igual que ahora.
- La contraseña **se mantiene** y sirve en todo momento: para el primer acceso, al cambiar de móvil o si el móvil no se entiende con la huella.
- Si el sensor falla, ni el login ni la pantalla de bloqueo dejan a nadie encerrado: ambos ofrecen la contraseña.
- Si el dispositivo no tiene sensor, no aparece ningún botón para activarla ni para entrar con ella. Solo se ve la lista de dispositivos, si hay alguno, para poder quitarlos (por ejemplo, un móvil perdido, desde el ordenador).

---

## 1. Activar la huella en un dispositivo

**Propuesta.**
- En Ajustes → Cuenta, una sección **«Entrar con huella»**:
  - El botón **«Activar en este dispositivo»** solo sale si el dispositivo tiene sensor (`isUserVerifyingPlatformAuthenticatorAvailable()`).
  - Antes de activarla **se pide la contraseña**: así, quien encuentre la sesión abierta no puede añadir su propia huella.
  - El móvil pide la huella y queda registrada.
- Debajo, la **lista de dispositivos** con huella: nombre («Android · Chrome»), fecha de alta y último uso, y un botón para quitar cada uno (por ejemplo, si se pierde el móvil). Quitar uno pide confirmación (`ConfirmDialog`).
- En una cuenta con contraseña temporal no se puede activar: primero hay que cambiarla.

**API** (con [SimpleWebAuthn](https://simplewebauthn.dev), `@simplewebauthn/server`, MIT):
- `POST /auth/passkeys/register/options` (con sesión y la contraseña) → opciones y reto.
- `POST /auth/passkeys/register` (con sesión) → comprueba la respuesta del móvil y guarda la clave.
- `GET /auth/passkeys` y `DELETE /auth/passkeys/:id`: la lista y quitar uno. Cada cuenta solo ve y quita los suyos.
- Se exige **verificación del usuario** (`userVerification: 'required'`): huella, cara o PIN del móvil; no basta con tocar una llave.

**Base de datos.** Tabla nueva `passkeys` (**necesita migración**, la aplicas tú después de una copia de seguridad):

| Columna | Qué es |
|---|---|
| `id` | Identificador de la clave (lo da el móvil) |
| `userId` | Cuenta (se borra con ella) |
| `publicKey` | Clave pública |
| `counter` | Contador de usos (detecta claves clonadas) |
| `transports` | Cómo se comunica (interna, USB…) |
| `deviceName` | «Android · Chrome», sacado del navegador |
| `createdAt`, `lastUsedAt` | Alta y último uso |

Se añade a `backup.ts` y `restore.ts`.

**Tests.** HTTP: sin contraseña no se registra; una cuenta no ve ni quita las claves de otra. e2e con el **autenticador virtual** de Chromium (Playwright lo permite): activar, ver en la lista, quitar.

## 2. Entrar con la huella

**Propuesta.**
- En la pantalla de entrada, el botón **«Entrar con huella»** (solo en un dispositivo donde ya se ha activado; sin ninguna guardada, el sistema pediría una llave USB). No hace falta escribir el correo: el móvil ofrece las cuentas con huella en ese dispositivo.
- Si funciona, la sesión es **la misma que con contraseña** (mismo token, misma cookie, misma duración y renovación).
- Si falla o se cancela, se queda en la pantalla con la contraseña.

**API.**
- `POST /auth/passkeys/login/options` → reto. El reto **no se guarda en la base de datos**: va firmado (como el token de sesión) con 5 minutos de validez, y se devuelve con la respuesta. No hace falta otra tabla. Cada reto vale **una sola vez**: al entrar se apunta la hora en la huella, y un reto pedido antes ya no sirve.
- `POST /auth/passkeys/login` → comprueba la firma con la clave pública guardada, sube el contador y entrega el token.
- El mismo **límite de intentos** que el login con contraseña.
- Una cuenta **desactivada** no entra, como ahora.

**Web.** Ruta `/api/auth/passkey` que guarda el token en la cookie `httpOnly`, igual que `/api/auth/login`.

**Tests.** HTTP: reto caducado o de otra cuenta → 401; cuenta desactivada → 401; el contador sube. e2e: entrar con el autenticador virtual.

## 3. Pedir la huella al abrir la app (bloqueo)

**Propuesta.**
- Al activar la huella en un dispositivo, el **bloqueo queda activado** en él. Se puede desactivar en Ajustes → Cuenta (es de cada dispositivo, no de la cuenta).
- Con el bloqueo activado, la app pide la huella:
  - **al abrirla**, y
  - **al volver a ella** tras estar en segundo plano más del tiempo elegido (ver la decisión 1).
- Mientras tanto se ve una **pantalla de bloqueo** que tapa los datos: logo, «Desbloquear con huella» y **«Entrar con contraseña»** (cierra la sesión y lleva al login, por si falla el sensor; hace falta conexión).
- Funciona **sin conexión**: es el móvil quien comprueba la huella (ver el punto 4).
- Si se llega desde una notificación o un enlace, se desbloquea y se sigue a esa dirección.
- Al cambiar de pestaña dentro de la app no se pide nada; solo al salir de la app.

**Dónde.** Web: `components/lock/AppLock.tsx` (pantalla), `lib/app-lock.ts` (cuándo bloquear: `visibilitychange` y la hora de salida en `sessionStorage`), ajuste en `localStorage`.

**Tests.** Unitario de cuándo toca bloquear (al abrir, al volver antes y después del tiempo). e2e: con el bloqueo, al recargar sale la pantalla y no se ven datos; con el autenticador virtual se desbloquea; «Entrar con contraseña» lleva al login.

Pulido después en [MEJORAS-17](MEJORAS-17.md): la sesión se cierra solo en ese dispositivo, la huella activada es de cada cuenta y, si se quita desde otro sitio, el dispositivo se entera.

## 4. Límites, dichos claramente

- **El bloqueo es una pantalla, no un cifrado.** Tapa la app para quien tenga el móvil desbloqueado en la mano. Los datos guardados para usar sin conexión siguen en el móvil; para leerlos haría falta conectar el móvil a un ordenador con herramientas de desarrollo. El bloqueo del propio móvil sigue siendo la primera protección.
- **Cualquier huella registrada en ese móvil sirve.** Si otra persona tiene su huella en tu móvil, puede entrar.
- **Las passkeys se sincronizan**: en iPhone con el llavero de iCloud y en Android con el gestor de contraseñas de Google. La huella «de este móvil» puede servir también en tus otros dispositivos con la misma cuenta de Apple o Google.
- **Va ligada a la dirección de la web.** Solo funciona en el dominio de producción (y en `localhost` para desarrollo), no en los *previews* de Vercel. Si algún día cambia la dirección, hay que activarla otra vez.
- **Cerrar sesión** cierra la sesión en todos los dispositivos (como ahora), pero **no quita la huella**: para volver a entrar basta con ella.

## 5. Seguridad de las cuentas

- **Al desactivar una cuenta** o al **restablecer su contraseña** (el administrador), se borran todas sus huellas: si alguien perdió el móvil o se sospecha un acceso, el administrador lo corta del todo.
- **Al cambiar la propia contraseña**, las huellas se mantienen (es la misma persona).
- Ningún administrador ve las claves de nadie; en la lista de cuentas solo sale **cuántos dispositivos con huella** tiene cada una.
- Permisos (MEJORAS-15): las rutas de huellas son de la propia cuenta, sin perfil; no cambian la tabla de permisos.

**Tests.** HTTP: tras desactivar o restablecer, la cuenta no tiene huellas y entrar con huella da 401.

## 6. Configuración y documentación

- Variables nuevas en la API: `WEBAUTHN_RP_ID` (el dominio de la web, sin `https://`) y `WEBAUTHN_ORIGIN` (la dirección completa de la web). En local, `localhost` y `http://localhost:3001`.
- `README.md`: las variables y cómo probar con el autenticador virtual.
- `PRIVACIDAD.md`: la huella no sale del móvil; qué se guarda (clave pública, nombre del dispositivo, fechas); los límites del punto 4.
- `@simplewebauthn/server` es ESM y carga sin `require` (ver «Dependencias de la API en Vercel» en el README). Comprobado en producción.

---

## Decisiones

Elegido el 12/12/2026: entrar con la huella en lugar de la contraseña **y** pedirla al abrir la app (opción B de la propuesta).

1. **Cuánto tiempo en segundo plano antes de volver a pedir la huella.** → **Elegida la A.**
   - **A (recomendada):** 1 minuto. Contestar un mensaje y volver no la pide; dejar el móvil un rato, sí.
   - B: siempre, al instante.
   - C: 5 minutos.
   - En los tres casos se podrá cambiar en Ajustes.

## Fases

Ordenadas para poder probar cada paso. La única migración va en la fase 1.

1. ✅ **Tabla `passkeys` y registro de la huella** (punto 1, API). **Migración** (`20261212200000_passkeys`, aplicada el 12/12/2026).
2. ✅ **Entrar con la huella** (punto 2, API) y borrarlas al desactivar o restablecer (punto 5).
3. ✅ **Web: activar, lista de dispositivos y botón de entrar** (puntos 1 y 2).
4. ✅ **Bloqueo al abrir la app** (punto 3).
5. ✅ **Configuración y documentación** (punto 6). Probado en un móvil real en producción el 12/12/2026 (en un *preview* no puede funcionar: es otro dominio).
