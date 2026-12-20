# Mejoras — vigésimo octava revisión: datos de salud cifrados en la base de datos

Objetivo: que quien entre en la base de datos, o consiga una copia de ella, no pueda leer los datos de salud ni saber de quién son.

**Estado:** aplazado (20 dic 2026). Sin código. Hoy la app es de uso personal y familiar. **Hay que hacerlo antes de que la use alguien más** (por ejemplo, un amigo), además de tener su consentimiento. Las decisiones del punto 11 siguen pendientes.

**Punto de partida (20 dic 2026):**
- Supabase cifra el disco y sus copias, y las copias que se guardan fuera van cifradas con `BACKUP_PASSWORD`.
- Dentro de la base, todo se lee tal cual: valores, notas, «Quimioterapia», nombres. Lo avisa [PRIVACIDAD.md](PRIVACIDAD.md), en «El límite técnico».

**La idea:** la API cifra antes de guardar y descifra al leer. La clave no está en la base de datos. La web, la base de casa y los avisos no cambian.

---

## 1. De qué protege y de qué no

| Situación | ¿Protege? |
|---|---|
| Alguien consigue la contraseña de la base o entra en Supabase | Sí |
| Se filtra una copia de la base | Sí, si la clave no va con ella |
| Alguien cambia de sitio datos cifrados, de un registro o perfil a otro | Sí: al leerlos, dan error |
| Alguien entra en Vercel, donde está la clave | **No**, si además tiene acceso a la base |
| Alguien entra en la app con la contraseña de una cuenta | **No**: ve lo que ve esa cuenta |
| Quien mantiene la app | **No**: tiene la clave |
| Un móvil desbloqueado con páginas guardadas para usar sin conexión | **No**: esta revisión no toca el móvil |

Para que ni quien mantiene la app pueda leerlos, tendría que cifrar el móvil (extremo a extremo). Se descarta: el servidor no podría calcular los avisos, y olvidar la contraseña podría suponer perder los datos.

## 2. Qué se cifra

| Tabla | Se cifra | Queda a la vista |
|---|---|---|
| `health_metrics` | Todas las medidas, **contexto**, lugar, notas y nombre del aparato | Fecha, origen (a mano, aparato o base) e identificadores |
| `health_events` | **Tipo de evento** y notas | Fechas e identificadores |
| `profiles` | **Nombre del perfil** | Identificador y fecha de alta |
| `custom_measures` | Nombre, unidad, decimales, rangos, grupo y avisos | Identificador, si está archivada y fecha |
| `Setting` | El valor: umbrales, medidas activas, tipos de evento, contextos y lugares propios, recordatorio | Qué ajuste es y cuándo cambió |

**Lo que seguirá viéndose aunque se cifre todo eso:**
- **Las fechas.** La base ordena y filtra por ellas. Se sabrá que un día hubo un registro o un evento, pero no cuál.
- **El identificador del perfil.** Es un código al azar, sin nombre, y hace falta para unir cada registro con su perfil.
- **Los correos de las cuentas y a qué perfiles acceden.** El correo se busca al iniciar sesión. Por él se puede deducir de qué familia son los datos.

## 3. Cómo se guarda

**Un solo texto cifrado por fila**, en una columna nueva (`secret`), y no una columna cifrada por medida:
- Las columnas de ahora son numéricas y no admiten texto cifrado: habría que crearlas de nuevo igualmente.
- Así tampoco se ve **qué** se midió, que ya dice mucho. Un CA-125 rellenado delata una enfermedad aunque no se lea el número.

**Detalles:**
- AES-256-GCM, con un número al azar distinto cada vez. Está en Node (`node:crypto`), es el mismo que usan las copias y no añade dependencias.
- El texto lleva delante una versión y qué clave se usó, para poder cambiar de clave más adelante.
- Va atado a su tabla, su perfil y su fila: copiado a otro sitio, no se descifra.
- `Setting.value` ya es JSON: guarda ahí el texto cifrado, sin columna nueva.

## 4. La clave

`DATA_KEY`: 32 bytes al azar, creados con un comando.

| Dónde | Para qué |
|---|---|
| Vercel, en la API | Producción |
| `api-app/.env` | Los comandos contra la base real (`profile`, `device`, `restore`) |
| Un gestor de contraseñas | **La copia de seguridad de la clave** |
| `.env.local` y la CI | Otras claves, de mentira, para la base ficticia |

- **Si se pierden todas las copias de la clave, los datos no se recuperan.** Tampoco con las copias de seguridad. Nada se convierte hasta haber guardado la clave y comprobado que esa copia funciona.
- **Nunca en el repositorio**, que es público, ni en la carpeta de las copias, ni en Supabase.
- **Sin clave, o con una mal escrita, la API no arranca.** Nunca guarda sin cifrar en silencio.
- **Si un dato no se puede descifrar, da error.** No se enseña vacío: parecería que no se apuntó nada.

## 5. Qué cambia en la API

Solo la capa que habla con la base (`persistence`). Los servicios siguen recibiendo los datos descifrados.

| Punto | Cambio |
|---|---|
| Filtros por contexto y lugar | Los hacía la base; pasan a hacerse en la API, después de descifrar. La web ya no los usa: filtra en la pantalla |
| Historial de las bases | Para reconocer las mediciones que solo llevan pulso y oxígeno, la base mira si tensión y peso están vacíos. Ya no podrá: hace falta una columna de sí o no que lo diga |
| Editar un registro | Se cambia un campo suelto; con un solo texto hay que leer, cambiar y volver a cifrar. En una transacción, para que dos ediciones a la vez no se pisen |
| Identificadores nuevos | Los crea la API antes de guardar, porque el cifrado va atado a ellos |
| `health_events.type` | Hoy tiene «Quimioterapia» como valor por defecto. Hay que quitarlo: si no, la base lo escribiría sola, sin cifrar, en todos los eventos |

| Archivo | Cambio |
|---|---|
| `src/common/data-cipher.ts` (nuevo) | Cifrar, descifrar y leer la clave. Con sus tests |
| `health.repository.ts`, `settings.repository.ts`, `profile.repository.ts` | Cifran al guardar y descifran al leer |
| `schema.prisma` | Las columnas nuevas y, al final, quitar las viejas |
| `scripts/encrypt-data.ts` (nuevo) | Convierte lo que ya hay y lo comprueba |
| `scripts/backup.ts`, `restore.ts`, `profile.ts`, `device.ts`, `seed.ts` | Ver el punto 6 |

## 6. Copias de seguridad y comandos

- **`backup`** sigue copiando la base tal cual, así que guardará los datos ya cifrados. Para recuperarla harán falta **las dos** claves: `BACKUP_PASSWORD` y `DATA_KEY`.
- **`restore`** tiene que aceptar también las copias de antes, sin cifrar, y cifrarlas al meterlas.
- **`profile -- export`** sigue dando los datos legibles: es para entregárselos a la persona.
- **`profile -- list` y `device -- list`** descifran los nombres.
- **`db:up`** crea la clave de mentira y mete los datos ficticios cifrados.

**Las copias antiguas siguen teniendo los datos legibles por dentro.** Las de fuera van cifradas con `BACKUP_PASSWORD` y se van borrando solas. Las de `api-app/backups/` no: hay que revisarlas y borrarlas a mano al terminar.

## 7. Cómo se pasa de una cosa a la otra

Sin parar la app, y pudiendo volver atrás hasta el último paso:

1. **Migración que solo añade:** columnas nuevas, y las viejas dejan de ser obligatorias. No borra nada.
2. **Primer despliegue:** guarda de las dos formas y lee la de siempre. Si algo va mal, se vuelve a la versión anterior sin perder nada.
3. **Conversión** de lo que ya hay, con `encrypt-data.ts`:
   - Sin `--confirm`, solo dice qué haría.
   - Después de cifrar, descifra **cada fila** y la compara con la original. Si una no coincide, se para.
   - Se puede repetir: salta lo ya convertido.
4. **Segundo despliegue:** lee y guarda solo lo cifrado. Se usa así unos días.
5. **Copia de seguridad** y última migración: borra las columnas viejas. **A partir de aquí no hay vuelta atrás** sin una copia.
6. **Limpieza:** Postgres conserva un tiempo en el disco lo borrado. Se reescriben las tablas (`VACUUM FULL`) para que no quede.

Las migraciones, la conversión y las copias en la base real las lanza quien mantiene la app, como hasta ahora.

**Hasta el paso 5 los datos siguen legibles en la base.** Quedarse a medias no protege de nada.

## 8. Rendimiento

Descifrar es rápido, pero una base de casa guarda muchas mediciones y cada fila ocupará más. Antes del primer despliegue se mide con la base ficticia, con un historial de base largo:
- cuánto tarda en cargar «Registros», antes y después;
- cuánto tarda en guardar un registro: para los avisos de tendencia, la API puede leer **todo el historial** del perfil, y ahora habría que descifrarlo. Si se nota, se lee solo el tramo que hace falta;
- cuánto crece la tabla, por el límite de espacio de Supabase.

## 9. Orden

1. **La pieza que cifra**, con tests: ida y vuelta, clave equivocada, texto manipulado y texto cambiado de fila.
2. **Migración que añade columnas** y los repositorios guardando de las dos formas. Probado en la base ficticia.
3. **Comandos y datos ficticios:** `backup`, `restore`, `profile`, `device`, `seed` y la CI.
4. **Conversión** en la ficticia y medición del punto 8.
5. **Producción**, pasos 1 a 4 del punto 7.
6. **Borrar las columnas viejas** y la limpieza.
7. **Documentos:** PRIVACIDAD.md (el límite técnico y la tabla de medidas) y README (la clave, cómo restaurar y qué hacer si se filtra).

**Se da por hecho cuando:**
- Mirando las tablas de la base no se lee ninguna medida, nota, contexto, tipo de evento ni nombre de perfil.
- La web, los avisos, los recordatorios, el informe y la base de casa funcionan igual.
- Una copia hecha después se restaura en una base vacía y se lee entera. También una de las de antes.
- Con otra clave, la API da error y no enseña ni guarda nada.

## 10. Riesgos

- **Perder la clave.** Es el mayor: cambia un riesgo de privacidad por uno de perderlo todo. Lo cubren la copia en el gestor de contraseñas y probar a restaurar.
- **Un fallo en la conversión.** Lo cubren la comparación fila a fila y no borrar nada hasta el final.
- **En Supabase ya no se podrán mirar ni corregir valores a mano.** Habrá que hacerlo desde la app o con un comando.
- **Si se filtra la clave**, hay que crear otra y volver a cifrarlo todo. El formato lo permite; el comando se haría cuando hiciera falta.

## 11. Por decidir

1. **¿Cifrar también los datos de la base de casa** (su nombre y los aparatos que ve)? Recomiendo que sí: un «Glucómetro» en la lista también dice algo, y cuesta poco más.
2. **¿Y el nombre de las cuentas?** Recomiendo que sí, por lo mismo. El correo no: hace falta para entrar.
3. **¿Dónde se guarda la copia de la clave?** Recomiendo un gestor de contraseñas y, además, impresa en casa.

**Antes de todo esto**, y sirva o no el plan: verificación en dos pasos en Supabase, Vercel, GitHub y el correo con el que se entra en ellos. Es lo que más protege y no lleva código.
