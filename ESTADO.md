# Estado del proyecto

Tercera revisión completa: 1 de enero de 2027, sobre el commit `917ee88`. La anterior fue el 27 de diciembre.

**En resumen:** todo lo publicado funciona y pasa sus pruebas. No hay nada urgente. Lo más importante que queda es terminar de probar la placa ESP32 y poner al día cuatro documentos.

> El repositorio es público. Los fallos de seguridad que alguien de fuera podría aprovechar no se escriben aquí hasta que están corregidos.

**Índice:** 1 Qué hay en marcha · 2 Qué se ha comprobado · 3 Pendiente · 4 Qué ha cambiado · 5 Sin probar en la realidad · 6 Decidido o aplazado · 7 Mantenimiento

---

## 1. Qué hay en marcha

```
Navegador ─► Web (Vercel) ─► API (Vercel) ─► Base de datos (Supabase, Frankfurt)
                              ▲
Raspberry ────────────────────┤
Placa ESP32 (en pruebas) ─────┤   cada una con su propio token,
Móvil con «Vitalai Base» ─────┘   para un solo perfil
      ▲
Dispositivos Bluetooth
```

| Parte | Carpeta | Versión | Cómo se actualiza |
|---|---|---|---|
| Web, [vitalai.cat](https://vitalai.cat) | `web-app` | Next.js 16 | Sola, al subir a `main` |
| API | `api-app` | NestJS 12, Prisma 7 | Sola, al subir a `main`. Las migraciones, a mano y antes de subir |
| Base en la Raspberry | `base-app` | Python | Desde la web: Ajustes → Bases |
| Base en la placa ESP32 | `esp32-app` | 0.1.3 | *Release* `esp32` en GitHub; se instala desde la web: Ajustes → Bases |
| App Android «Vitalai Base» | `movil-app` | 0.7 | *Release* en GitHub; la app avisa |

## 2. Qué se ha comprobado

**Pruebas**

| Qué | Resultado |
|---|---|
| Web | ✅ 429 de 429 |
| Web de principio a fin, con accesibilidad | ✅ 57 de 57 |
| API | ✅ 795 de 795 |
| Raspberry | ✅ 70 de 70, en la CI |
| Android | ✅ 56 de 56, del 30 de diciembre; su código no ha cambiado desde entonces |
| ESP32 | ✅ Decide lo mismo que la Raspberry en 63 833 casos |
| Tipos, estilo y reglas entre capas | ✅ Sin errores |

**Seguridad y datos**

| Qué | Resultado |
|---|---|
| Vulnerabilidades en lo que se publica | ✅ 0 en la web y 0 en la API |
| Vulnerabilidades en las herramientas de desarrollo | ⚠️ 6 avisos de GitHub, todos de `minimatch` (A1) |
| Claves o contraseñas en lo subido desde la última revisión | ✅ Ninguna |
| Código nuevo de las bases y de las plantillas de informe | ✅ Leído: cada ruta pide su permiso y su perfil, y los códigos de enlace valen una vez y 15 minutos |
| Migraciones en la base de datos real | ✅ Todas aplicadas |
| Recuperar una copia de seguridad | ✅ La CI hace una copia, la restaura y la compara, con datos inventados |
| Copia automática | ✅ Diaria y sin faltar ningún día desde el 19 de diciembre; la última, hoy |

**Código y funcionamiento**

| Qué | Resultado |
|---|---|
| Web y API publicadas | ✅ Responden. La CI, en verde en `dev` y `main` |
| Raspberry de casa | ❔ No contestaba desde el ordenador de la revisión. Mirar en Ajustes → Bases cuándo se conectó |
| Textos en castellano y catalán | ✅ 946 en cada idioma, sin faltar ninguno |
| Código repetido | ✅ 1,6 %, como en la revisión anterior |
| Código sin usar o tareas a medias (`TODO`) | ✅ Nada importante |
| Documentos | ⚠️ Cuatro se han quedado atrás (A4) |

## 3. Pendiente

### A. Conviene hacerlo

| | Qué | Por qué |
|---|---|---|
| **A1** | Actualizar `minimatch` en la web y en la API | Solo lo usan las herramientas de desarrollo: no llega a lo publicado. La PR 27 de Dependabot arregla la web, pero va a `main`: mejor hacerlo en `dev`. En la API la trae `@nestjs/cli`, que en su última versión (12.1.0) sigue pidiendo la antigua: un `overrides` en su `package.json`, o esperar |
| **A2** | Comprobar que la ESP32 en uso lleva la 0.1.3 y poner la contraseña de su red en una etiqueta | Solo desde esa versión se puede volver a enlazar con un móvil. Hacerlo **antes de llevarla a otra casa** |
| **A3** | Guardar de qué dispositivo viene una medición leída desde la web | Ahora solo lo hace el pulso. La tensión, el oxígeno, la glucosa y la temperatura quedan como escritas a mano, y [PRIVACIDAD.md](PRIVACIDAD.md) dice lo contrario |
| **A4** | Poner al día cuatro documentos | [README.md](README.md) no nombra la ESP32. [PRIVACIDAD.md](PRIVACIDAD.md) tampoco, ni que la contraseña de la red de la base se guarda en Vitalai. [MEJORAS-33.md](MEJORAS-33.md) da por probar el enlace desde el móvil, que ya funciona. [INPUTS.md](INPUTS.md) no recoge los anchos nuevos ni el botón Bluetooth dentro del campo |
| **A5** | Que la CI compile la ESP32 y la compare con la Raspberry | Hoy esa prueba se lanza a mano: un cambio en `base-app` podría separarlas sin que nadie se entere |

### B. Terminar de probar la placa ESP32

La lista completa está en [MEJORAS-33.md](MEJORAS-33.md), punto 5. Lo que decide si se queda:

- **Que no pierda nada:** una hora sin wifi, un corte de luz con mediciones en la cola y 10 minutos sin la banda.
- **Que avise** cuando el pulso sale de los umbrales, como la Raspberry.
- **Que se recupere:** contraseña de la wifi mal escrita, base borrada en la web y versión nueva que no arranca.
- **Siete días seguidos** sin reinicios por fallo ni mediciones perdidas.

### C. Esperar

**C1. Pasar a Prisma 8: de momento no conviene.** Volver a mirarlo a lo largo de 2027.

- Es una reescritura: cambian las consultas (unas 450 en la API) y el sistema de migraciones.
- Aún no tiene los códigos de error como `P2002`, que la API usa para responder 404, 400 o 409.
- Prisma 7 recibe arreglos y parches de seguridad **hasta el 22 de junio de 2028**.

**C2. Quitar dos apoyos de las herramientas cuando sobren.** Volver a mirarlo a finales de marzo de 2027.

- **TypeScript 6**, que sigue instalado junto al 7 para `typescript-eslint`, Next.js y Nest. Sobra cuando los tres funcionen solo con el 7.
- **`@eslint/compat` y los `overrides`** de [package.json](web-app/package.json) de la web. Sobran cuando `react`, `jsx-a11y` e `import` admitan ESLint 10.

## 4. Qué ha cambiado desde la revisión anterior

Lo corregido el 26 y el 27 de diciembre está en la [versión anterior de este documento](https://github.com/JordiGL/sistema-salud/blob/917ee88/ESTADO.md#4-corregido).

**Nuevo**

| Qué | Cómo está |
|---|---|
| **Plantillas de informe** ([MEJORAS-32.md](MEJORAS-32.md)) | Se crean en Ajustes y se eligen al generar el informe, que sale por apartados, con el valor anterior y lo que falta |
| **La base en una placa ESP32** ([MEJORAS-33.md](MEJORAS-33.md)) | Lee el pulso y lo envía en una placa de verdad. Se prepara desde la web con un cable y se vuelve a enlazar desde un móvil, sin ordenador |
| **Nuevo registro y editar** | Solo salen las medidas que se usan; el resto se añade desde una lista con buscador. Los análisis, en filas compactas |
| **Bluetooth dentro de cada campo** | Pulso, tensión, oxígeno, glucosa y temperatura. La tensión y el oxígeno rellenan también el pulso |
| Volver a enlazar una base | Enseña directamente el código y solo los pasos de ese tipo de base |
| Contraseñas | Se pueden ver con un ojo, en la web y en la app |
| App Android 0.7 | Icono propio |

**Corregido**

| Qué pasaba | Qué se ha hecho |
|---|---|
| Avisos, eventos y algunos botones tenían poco contraste | Cumplen WCAG AA, con prueba automática |
| El programa de la ESP32 fallaba en la placa de verdad | Corregido y probado en ella |
| Al quedarse sin wifi a mitad de los cambios, la red de la base desaparecía y había que esperar | «Abrir de nuevo» en la web |
| La descarga de la app 0.7 era, por error, la 0.3: avisaba siempre de una versión nueva y llevaba el icono antiguo | Publicado el archivo correcto. El README de la app pide ahora comprobar lo publicado |
| En el móvil, la fecha salía cortada al editar un registro | Tiene más ancho que la hora, en los cuatro formularios |

## 5. Sin probar en la realidad

| Qué | Cómo está |
|---|---|
| Tensiómetro, pulsioxímetro, báscula, glucómetro y termómetro | Hechos según el estándar Bluetooth y probados con datos de ejemplo, en las bases y en la web. Algunos modelos usan un sistema propio y no funcionarán: mirar que sean compatibles **antes de comprarlos** |
| Dos bases a la vez en la misma casa | Sin probar |
| Restaurar entera una de tus copias reales | Sin probar. Sí se comprobó en diciembre que se descifra y se lee (punto 7) |

La banda de pulso sí está probada: en la Raspberry, en el móvil (también una noche entera con la pantalla apagada) y en la ESP32, durante ratos cortos.

## 6. Decidido o aplazado

- **Cifrar los datos de salud dentro de la base de datos** ([MEJORAS-28.md](MEJORAS-28.md)): aplazado. Hay que hacerlo **antes de que use la app alguien de fuera de la familia**. Hoy, quien entre en Supabase puede leerlos.
- **Cifrar la memoria de la ESP32:** no tiene vuelta atrás. Se decide cuando acaben sus pruebas. Hasta entonces, quien tenga la placa en la mano podría leer la clave de la wifi: si se pierde, borrar la base en la web y cambiar esa clave.
- **Google Play:** no se publica de momento. La app se descarga desde vitalai.cat.
- **Avisar si el móvil deja de vigilar o se queda sin cobertura:** descartado.
- **Plantillas de informe con pruebas que el perfil no lleva:** descartado. Usan solo las medidas del perfil.

## 7. Mantenimiento

| Cada cuánto | Qué |
|---|---|
| **Si avisa de que falta la copia** | Encender el ordenador que las hace: la copia empieza sola al iniciar sesión |
| **Cada mes** | Mirar que las copias lleguen a Google Drive: Vitalai sabe que se han hecho, no que se hayan subido. Aceptar las actualizaciones menores de Dependabot si la CI está en verde. Actualizar las bases si la web lo ofrece |
| **Cada 3 meses** (la próxima, a finales de marzo) | Descifrar la última copia sin restaurarla: desde `api-app`, `npm run restore -- "G:/Mi unidad/Copias Vital.ai/<archivo>"`, **sin** `--confirm`. Enseña cuántos datos hay y no cambia nada |
| **Cada 6 meses** | Mirar los avisos de Supabase (Advisors) y GitHub (Security). Actualizar el sistema de la Raspberry: `sudo apt update && sudo apt upgrade` |
| **Cada año** | Comprobar que el dominio se renueva |
| **Al cambiar `base-app`** | Cambiar también `esp32-app` y lanzar `python esp32-app/tests/comparar.py` (hasta que lo haga la CI, A5) |

**Lo que no se puede perder.** Tiene que estar guardado también fuera de tu ordenador:

- La contraseña de las copias (`BACKUP_PASSWORD`). Sin ella no sirve ninguna.
- La clave de firma de Android y su contraseña. Sin ellas no se puede actualizar la app instalada: habría que desinstalarla y emparejar de nuevo.
- El acceso a GitHub, Vercel, Supabase y el dominio, con verificación en dos pasos. De GitHub se actualizan la web, la API, la Raspberry, la ESP32 y la app.
