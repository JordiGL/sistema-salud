# Estado del proyecto

Revisión completa del 26 de diciembre de 2026, sobre el commit `fd27f51`. Ese mismo día se corrigió casi todo lo encontrado: el punto 3 dice qué queda y el 4, qué se corrigió.

**En resumen:** todo funciona y pasa sus pruebas. Solo quedan detalles.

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
| API | `api-app` | NestJS 12, Prisma 7 | Sola, al subir a `main`. Las migraciones, a mano |
| Base en la Raspberry | `base-app` | Python | Desde la web: Ajustes → Bases |
| App Android «Vitalai Base» | `movil-app` | 0.6 | Release en GitHub; la app avisa |

## 2. Qué se ha comprobado

| Qué | Resultado |
|---|---|
| Pruebas de la web | ✅ 383 de 383 |
| Pruebas de la web de principio a fin, con accesibilidad | ✅ 53 de 53 |
| Pruebas de la API | ✅ 738 de 738 |
| Pruebas de la Raspberry | ✅ 64 de 64 |
| Pruebas de Android | ✅ 41 de 41 |
| Tipos, estilo y reglas entre capas | ✅ Sin errores |
| Vulnerabilidades en lo publicado | ✅ 0 en la web y 0 en la API |
| Claves o contraseñas en el historial de git | ✅ Ninguna |
| Permisos entre perfiles | ✅ Todas las rutas de perfiles y cuentas piden permiso y cada consulta filtra por perfil |
| Migraciones en la base de datos real | ✅ Todas aplicadas (lo comprueba la CI) |
| **Recuperar una copia de seguridad** | ✅ Copia y restauración en dos bases de prueba: contenido idéntico en las 12 tablas. Ahora se comprueba sola en la CI |
| Copia automática | ✅ La última, el 25 de diciembre. La hace un ordenador: en diciembre faltan los días 5, 6, 7, 16 y 17, que estaba apagado |
| Código repetido | ✅ 1,3 %. Casi todo son reglas que la web y la API comparten a propósito, con una prueba que avisa si se separan |

La recuperación completa se ha probado con datos inventados. Una copia real se ha descifrado y leído bien, sin restaurarla (26 de diciembre de 2026).

## 3. Pendiente

Gravedad: 🟡 cuando toque · ⚪ detalle.

**C1 ⚪ Pasar a Prisma 8.** Se puede, pero de momento no conviene (mirado el 26 de diciembre de 2026):

- Salió el 22 de diciembre y es una reescritura: cambian las consultas (unas 450 en la API) y el sistema de migraciones.
- Aún no tiene los códigos de error como `P2002`, que la API usa para responder 404, 400 o 409.
- Prisma 7 recibe arreglos y parches de seguridad **hasta el 22 de junio de 2028**. Volver a mirarlo a lo largo de 2027.

**C2 ⚪ Quitar dos apoyos cuando ya no hagan falta** (volver a mirarlo a finales de marzo de 2027):

- **TypeScript 6**, que sigue instalado junto al 7 para las herramientas que aún lo necesitan (`typescript-eslint`, Next.js y Nest). Sobra cuando los tres funcionen solo con el 7.
- **`@eslint/compat` y los `overrides`** de [package.json](web-app/package.json) de la web. Sobran cuando `react`, `jsx-a11y` e `import` admitan ESLint 10.

## 4. Corregido

El 26 de diciembre de 2026.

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
| La app Android avisaba siempre de una versión nueva, aunque ya la tuviera (27 de diciembre) | Desde la 0.6 compara con la versión que dice Android, y se compila siempre desde cero |
| Al reinstalar la app o cambiar de móvil no se podía volver a enlazar la misma base (27 de diciembre) | «Volver a enlazar» en Ajustes → Bases da un código para esa base. Conserva los dispositivos y el historial |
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
