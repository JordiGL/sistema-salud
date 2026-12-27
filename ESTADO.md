# Estado del proyecto

Segunda revisión completa: 27 de diciembre de 2026, sobre el commit `8fc5f77`. La primera fue el día 26. Lo encontrado se corrigió el mismo día: el punto 3 dice qué queda y el 4, qué se corrigió.

**En resumen:** todo funciona, está publicado y pasa sus pruebas. Quedan dos cosas por esperar, ninguna urgente, y dos fases de las plantillas de informe.

> El repositorio es público. Los fallos de seguridad que alguien de fuera podría aprovechar no se escriben aquí hasta que están corregidos.

**Índice:** 1 Qué hay en marcha · 2 Qué se ha comprobado · 3 Pendiente · 4 Corregido · 5 Sin probar en la realidad · 6 Decidido o aplazado · 7 Mantenimiento

---

## 1. Qué hay en marcha

```
Navegador ─► Web (Vercel) ─► API (Vercel) ─► Base de datos (Supabase, Frankfurt)
                              ▲
Raspberry en casa ────────────┤   cada una con su propio token,
Móvil con «Vitalai Base» ─────┘   para un solo perfil
      ▲
Dispositivos Bluetooth
```

| Parte | Carpeta | Versión | Cómo se actualiza |
|---|---|---|---|
| Web, [vitalai.cat](https://vitalai.cat) | `web-app` | Next.js 16 | Sola, al subir a `main` |
| API | `api-app` | NestJS 12, Prisma 7 | Sola, al subir a `main`. Las migraciones, a mano y antes de subir |
| Base en la Raspberry | `base-app` | Python, al día | Desde la web: Ajustes → Bases |
| App Android «Vitalai Base» | `movil-app` | 0.6 | Release en GitHub; la app avisa |

## 2. Qué se ha comprobado

**Pruebas**

| Qué | Resultado |
|---|---|
| Web | ✅ 404 de 404 |
| Web de principio a fin, con accesibilidad | ✅ 54 de 54 |
| API | ✅ 793 de 793 |
| Raspberry | ✅ 62 de 62 |
| Android | ✅ 56 de 56 |
| Tipos, estilo y reglas entre capas | ✅ Sin errores |

**Seguridad y datos**

| Qué | Resultado |
|---|---|
| Vulnerabilidades conocidas en las dependencias | ✅ 0 en la web y 0 en la API. Sin alertas en GitHub |
| Claves o contraseñas en el historial de git | ✅ Ninguna |
| Permisos entre perfiles | ✅ Una prueba recorre todas las rutas de la API |
| Migraciones en la base de datos real | ✅ Todas aplicadas |
| Recuperar una copia de seguridad | ✅ La CI hace una copia, la restaura y compara el contenido, con datos inventados |
| Copia automática | ✅ Diaria desde el 18 de diciembre; la última, hoy. En diciembre faltan los días 5, 6, 7, 16 y 17, con el ordenador apagado |

**Código y funcionamiento**

| Qué | Resultado |
|---|---|
| Web y API publicadas | ✅ Responden |
| Raspberry de casa | ✅ En marcha, con el sistema al día y sitio de sobra. Va a 71–76 °C por los pines soldados: es la placa de pruebas y se cambiará por una nueva |
| Textos en castellano y catalán | ✅ 890 en cada idioma, sin faltar ninguno |
| Guías de botones, campos, ventanas y contadores | ✅ Se cumplen |
| Código repetido | ✅ 1,6 %. Casi todo son reglas que la web y la API comparten a propósito, con una prueba que avisa si se separan |
| Código sin usar o tareas a medias (`TODO`) | ✅ Nada importante |

## 3. Pendiente

**C1. Pasar a Prisma 8: de momento no conviene.** Volver a mirarlo a lo largo de 2027.

- Salió el 22 de diciembre de 2026 y es una reescritura: cambian las consultas (unas 450 en la API) y el sistema de migraciones.
- Aún no tiene los códigos de error como `P2002`, que la API usa para responder 404, 400 o 409.
- Prisma 7 recibe arreglos y parches de seguridad **hasta el 22 de junio de 2028**.

**C2. Quitar dos apoyos de las herramientas cuando sobren.** Volver a mirarlo a finales de marzo de 2027.

- **TypeScript 6**, que sigue instalado junto al 7 para `typescript-eslint`, Next.js y Nest. Sobra cuando los tres funcionen solo con el 7.
- **`@eslint/compat` y los `overrides`** de [package.json](web-app/package.json) de la web. Sobran cuando `react`, `jsx-a11y` e `import` admitan ESLint 10.

**C3. Plantillas de informe: fases 2 y 3.** Plan en [MEJORAS-32.md](MEJORAS-32.md).

- La fase 1 está hecha: se crean en Ajustes → Informe y se eligen al generar el informe.
- Faltan el informe de «primera visión» (apartados, último valor aunque sea anterior al periodo y «Sin datos») y el ejemplo «Anemia», cuya lista conviene que vea antes un médico.

## 4. Corregido

**27 de diciembre de 2026**

| Qué pasaba | Qué se ha hecho |
|---|---|
| La app Android avisaba siempre de una versión nueva, aunque ya la tuviera | Desde la 0.6 compara con la versión que dice Android, y se compila siempre desde cero |
| Al reinstalar la app o cambiar de móvil no se podía volver a enlazar la misma base | «Volver a enlazar» en Ajustes → Bases da un código para esa base. Conserva los dispositivos y el historial |
| Poner a una base un nombre que ya existía daba «Error interno» | La web dice que ese nombre ya está en uso |
| Crear una base abría dos ventanas seguidas | Todo está en una |
| En el móvil, el teclado tapaba las ventanas | Se recolocan encima del teclado |
| Entrar en las opciones de una base pedía varios pasos y había dos códigos distintos | Se abren tocando el engranaje, con los pasos a la vista y una sola clave, siempre la misma |
| **La red «Vitalai base» no tenía contraseña:** alguien cercano podía leer la de la wifi mientras se escribía | La red va cifrada y su contraseña, que sale en la web, sustituye al código. Probado con la Raspberry y un móvil. **Hay que actualizar cada base** (Ajustes → Bases); hasta entonces sigue con el sistema anterior |
| Dos órdenes a la vez a bases distintas del mismo perfil podían perderse | Cada una se guarda sin tocar las demás. Probado con 40 a la vez |
| Dos códigos pedidos a la vez con el mismo nombre creaban dos bases iguales | La segunda se llama «Casa 2» |
| Quedaban actualizaciones pequeñas en la web y en el sistema de la Raspberry | Puestas |
| MEJORAS-22 y MEJORAS-31 se habían quedado atrás | Al día |
| Una prueba de Android fallaba de vez en cuando | Era la prueba, no la app. Repetida 240 veces sin fallos |

**26 de diciembre de 2026**

| Qué pasaba | Qué se ha hecho |
|---|---|
| **La web se recargaba sola y se perdía lo escrito** al cerrar una ventana mientras llegaban datos nuevos | Las medidas se aplican sin pedir la página otra vez, y cerrar una ventana ya no afecta a Next.js ([close-on-back.ts](web-app/src/lib/close-on-back.ts)). Con una prueba de principio a fin |
| **Un pulsioxímetro que se deja puesto llenaría el historial** | Se guarda uno cada «Guardar en el historial cada», el mismo ajuste del pulso, o antes si el oxígeno baja 3 puntos. En la Raspberry y en el móvil |
| Con el ordenador de las copias apagado, nadie se enteraba de que faltaban | A los 3 días sin copia llega una notificación a los administradores, y la fecha de la última se ve en Ajustes → Cuenta |
| Dos tablas sin *Row Level Security*, que las demás sí tenían | Migración `20261226100000_rls_remaining_tables` y una prueba que lo exige en todas |
| El límite de peticiones de las bases era común a todas | Cuenta por la dirección de cada casa ([client-ip.ts](api-app/src/common/client-ip.ts)) |
| Cambiar la contraseña no tenía límite de intentos | 5 por minuto |
| Una sesión se renovaba para siempre | A los 90 días hay que volver a entrar |
| Un error de Prisma podía dejar datos de salud en los registros | Ese mensaje ya no se guarda |
| Una nota con un carácter nulo daba «Error interno» | Responde que el texto no es válido |
| La app Android no decía de qué día era la última medición | «ayer 09:30», «24 dic 09:30» |
| La conexión Bluetooth de Android no tenía pruebas | 19 pruebas con un Android simulado: conectar, emparejarse, cortes, sin internet, pausa y base revocada |
| Al activar las notificaciones se aceptaba cualquier dirección | Solo las de los servicios de los navegadores (Google, Mozilla, Microsoft y Apple) |
| Las guías de estilo no se habían comparado con el código | Se cumplen, salvo tres botones a todo el ancho, ya corregidos |
| `api-app/vercel.json` usaba un formato antiguo (`builds`) | El actual: Vercel detecta NestJS. Probado antes en una rama |
| La columna `band` de las bases ya no se usaba | Borrada (migración `20261226210000_drop_device_band`) |
| TypeScript 7 y ESLint 10 no se podían poner | Puestos. Dan los mismos errores y avisos que antes, comprobado con archivos mal escritos a propósito |
| No se comprobaba que una copia se recupera | `npm run check:restore`, también en la CI |
| La prueba de permisos usaba una lista escrita a mano | La saca de la propia aplicación |
| Dependabot no miraba la Raspberry ni Android | Los mira cada mes |
| `main` se podía borrar o reescribir por error | GitHub lo impide (regla «Proteger main») |
| Las alertas de vulnerabilidades de GitHub estaban apagadas | Activadas, y Dependabot propone la corrección |
| Los comandos de `api-app/scripts` no pasaban el control de estilo | Corregidos, y la CI los revisa |
| README, PRIVACIDAD, MEJORAS-25 y el README de la base no decían la verdad en varios puntos | Corregidos |

## 5. Sin probar en la realidad

| Qué | Cómo está |
|---|---|
| Tensiómetro, pulsioxímetro, báscula, glucómetro y termómetro | Hechos según el estándar Bluetooth y probados con datos de ejemplo. Algunos modelos usan un sistema propio y no funcionarán: mirar que sean compatibles **antes de comprarlos** |
| Móvil y Raspberry a la vez en la misma casa | Sin probar |
| Restaurar entera una de tus copias reales | Sin probar. Sí se ha comprobado que se descifra y se lee (punto 7) |

La banda de pulso sí está probada, en la Raspberry y en el móvil, también una noche entera con la pantalla apagada.

## 6. Decidido o aplazado

- **Cifrar los datos de salud dentro de la base de datos** ([MEJORAS-28.md](MEJORAS-28.md)): aplazado. Hay que hacerlo **antes de que use la app alguien de fuera de la familia**. Hoy, quien entre en Supabase puede leerlos.
- **Google Play:** no se publica de momento. La app se descarga desde vitalai.cat.
- **Avisar si el móvil deja de vigilar o se queda sin cobertura:** descartado.

## 7. Mantenimiento

| Cada cuánto | Qué |
|---|---|
| **Si avisa de que falta la copia** | Encender el ordenador que las hace: la copia empieza sola al iniciar sesión |
| **Cada mes** | Mirar que las copias lleguen a Google Drive: Vitalai sabe que se han hecho, no que se hayan subido. Aceptar las actualizaciones menores de Dependabot si la CI está en verde. Actualizar la Raspberry si la web lo ofrece |
| **Cada 3 meses** | Descifrar la última copia sin restaurarla: desde `api-app`, `npm run restore -- "G:/Mi unidad/Copias Vital.ai/<archivo>"`, **sin** `--confirm`. Enseña cuántos datos hay y no cambia nada |
| **Cada 6 meses** | Mirar los avisos de Supabase (Advisors) y GitHub (Security). Actualizar el sistema de la Raspberry: `sudo apt update && sudo apt upgrade` |
| **Cada año** | Comprobar que el dominio se renueva. Revisar este documento |

**Lo que no se puede perder.** Tiene que estar guardado también fuera de tu ordenador:

- La contraseña de las copias (`BACKUP_PASSWORD`). Sin ella no sirve ninguna.
- La clave de firma de Android y su contraseña. Sin ellas no se puede actualizar la app instalada: habría que desinstalarla y emparejar de nuevo.
- El acceso a GitHub, Vercel, Supabase y el dominio, con verificación en dos pasos. De GitHub se actualizan la web, la API y la Raspberry.
