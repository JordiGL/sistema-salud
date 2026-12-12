# Mejoras — decimoséptima revisión: pulir la huella

Objetivo: corregir lo que salió al repasar MEJORAS-16 después de probarla en el móvil. Son detalles de uso, no fallos de seguridad. No hace falta migración.

---

## 1. «Entrar con contraseña» del bloqueo solo cierra la sesión en ese dispositivo

**Problema.** En la pantalla de bloqueo, «Entrar con contraseña» usa el mismo cierre de sesión que el menú, que anula la sesión en **todos** los dispositivos. Si el sensor falla en el móvil, también te echa del ordenador.

**Propuesta.**
- La pantalla de bloqueo borra la cookie de sesión **solo en ese dispositivo** y lleva al login. No llama a la API.
- «Cerrar sesión» del menú sigue igual: cierra en todos.
- Como ahora, se borran las páginas guardadas y se conservan los registros pendientes de enviar.

**Seguridad.** No se pierde nada: el token está en una cookie `httpOnly` que ningún script puede leer ni copiar. Al borrarla, ese dispositivo deja de tener sesión, y para volver hay que escribir la contraseña.

**Dónde.** Web: `POST /api/auth/logout` con `{ "scope": "device" }`, que borra la cookie sin avisar a la API. Y `AppLock.tsx`.

**Tests.**
- Unitario de la ruta: con `scope: "device"` no se llama a la API y la cookie se borra.
- e2e: el mock apunta las llamadas a `/auth/logout`; tras «Entrar con contraseña» en el bloqueo no hay ninguna.

## 2. La huella activada es de cada cuenta, no del dispositivo

**Problema.** El dispositivo guarda una sola marca de «huella activada», sin decir de qué cuenta es. Si en un móvil compartido otra persona entra con su contraseña, también le sale el bloqueo. Además, la comprobación del punto 3 podría borrar la marca de la otra cuenta por error.

**Propuesta.**
- La marca guarda **cuenta → huella**: varias cuentas en el mismo dispositivo, cada una con la suya.
- El **bloqueo** solo salta si la cuenta que ha entrado tiene la huella activada en ese dispositivo.
- El **login** ofrece «Entrar con huella» si alguna cuenta la tiene activada allí: aún no se sabe quién va a entrar, y el sistema muestra las cuentas disponibles.
- Al entrar con la huella, la web dice a qué cuenta ha entrado, para apuntarlo.

**Cómo sabe el script de antes de pintar qué cuenta es.** La cookie de sesión no se puede leer desde el navegador. El servidor pone el identificador de la cuenta en `<html data-user="…">`, y el script lo compara con las marcas. Solo es el identificador interno: ni correo ni nombre.

**Dónde.**
- Web: `lib/passkeys.ts` (marcas por cuenta), `lib/app-lock-script.ts` y `app-lock.ts` (leer `data-user`) y `[locale]/layout.tsx` (con `getSessionUserId()`).
- La ruta `/api/auth/passkey` devuelve también el identificador de la cuenta.
- La marca antigua (sin cuenta) se adopta para la primera cuenta que la use, así nadie tiene que activarla otra vez.

**Tests.**
- Unitario: dos cuentas en el mismo dispositivo, el bloqueo solo salta para la que la tiene activada. El script y la app deciden lo mismo.
- e2e: con la huella de una cuenta activada, entrar con otra no muestra el bloqueo.

## 3. Si se quita la huella de un dispositivo, ese dispositivo se entera

**Problema.** Si quitas la huella del móvil desde el ordenador, el móvil la sigue pidiendo al abrir la app y se desbloquea igual, porque la comprobación es local. No es un riesgo (la huella sigue siendo tuya), pero confunde.

**Propuesta.**
- Al abrir la app **con conexión**, se pide la lista de huellas de la cuenta. Si la de este dispositivo ya no está, se borra la marca. Si en ese momento la app está bloqueada, **no se desbloquea sola** (podría ser un móvil perdido al que acabas de quitar la huella): se cierra la sesión en ese dispositivo y hay que entrar con la contraseña.
- Sin conexión no se toca nada: se sigue pidiendo.
- Si la marca dice «sincronizada» (la huella vino del llavero de Google o Apple y no se sabía su identificador), se apunta el identificador real la primera vez que se usa, al entrar o al desbloquear.
- **Al quitar una huella**, se avisa también al gestor de contraseñas del dispositivo para que la borre (*Signal API*, `sendSignal` de SimpleWebAuthn). Hoy lo hace Chrome; donde no esté disponible no pasa nada.

**Dónde.** Web: `AppLock.tsx` (la comprobación al abrir), `lib/passkeys.ts` y `PasskeySettings.tsx` (el aviso al quitarla).

**Tests.**
- Unitario: con la lista sin la huella de este dispositivo se borra la marca; con la red caída no.
- e2e: quitar la huella en el mock, abrir de nuevo y que lleve al login.

## 4. El script de emergencia también borra las huellas

**Problema.** `api-app/prisma/reset-password.ts` cambia la contraseña directamente en la base de datos, pero no borra las huellas ni cierra las sesiones. Restablecer desde la administración hace las dos cosas.

**Propuesta.** Que haga lo mismo que restablecer desde la administración: borrar las huellas de la cuenta y cerrar sus sesiones (`sessionVersion + 1`). Al terminar, dice cuántas huellas ha borrado.

**Nota.** El script está **fuera de git** (no se sube nunca), así que el cambio solo queda en este equipo. Se prueba a mano.

## 5. Test del contador de usos

**Problema.** MEJORAS-16 dice que un test comprueba que el contador sube, pero no existe. Las huellas de Google y Apple dejan el contador siempre a 0. Los sensores que sí lo usan lo suben en cada uso, y si baja es señal de una clave clonada.

**Propuesta.** El sensor de mentira de los tests acepta un contador. El test comprueba que:
- entrar con 1 y después con 2 funciona, y se guarda el último;
- volver a 1 da 401.

**Dónde.** API: `testing-authenticator.ts` y `passkeys.http.spec.ts`.

## 6. Documentación

- `PRIVACIDAD.md`: «Entrar con contraseña» en el bloqueo solo cierra la sesión en ese dispositivo; la marca de huella es de cada cuenta.
- `README.md`: lo mismo, en «Entrar con huella».
- `MEJORAS-16.md`: el punto 3 remite aquí.

---

## Decisiones

1. **Huella por cuenta (punto 2).** → **Elegida la A.**
   - **A (recomendada):** hacerlo. Además de servir para un móvil compartido, evita que la comprobación del punto 3 borre la huella de otra cuenta.
   - B: dejarlo como está. Entonces el punto 3 solo comprobaría la lista si la marca coincide con alguna huella de la cuenta que ha entrado.

## Fases

1. ✅ **El bloqueo solo cierra la sesión en ese dispositivo** (punto 1).
2. ✅ **Huella por cuenta** (punto 2). Antes que la 3.
3. ✅ **Comprobar al abrir y avisar al quitarla** (punto 3).
4. ✅ **Test del contador y script de emergencia** (puntos 4 y 5).
5. ✅ **Documentación** (punto 6).
