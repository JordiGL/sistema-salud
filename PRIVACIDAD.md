# Privacidad y protección de datos

> Esto es un resumen práctico, no asesoramiento jurídico. Ante cualquier duda sobre un caso concreto, consulta a un profesional o a la Agencia Española de Protección de Datos (AEPD) o, en Cataluña, a la Autoritat Catalana de Protecció de Dades (APDCAT).

## Qué normas aplican

- **RGPD** (Reglamento (UE) 2016/679) y, en España, la **LOPDGDD** (Ley Orgánica 3/2018).
- Los datos de salud son una **categoría especial** (art. 9 RGPD): en general está prohibido tratarlos salvo excepciones, y exigen más protección.

## Uso actual: personal o familiar

Vitalai se usa para los datos de salud propios o de un familiar, sin ofrecerla a terceros ni cobrar. Ese uso entra en la **exclusión doméstica** del RGPD (art. 2.2.c): el RGPD no se aplica a las actividades "exclusivamente personales o domésticas".

La exclusión tiene una condición importante: **los datos no pueden estar al alcance de cualquiera**. El Tribunal de Justicia de la UE (asunto *Lindqvist*, C-101/01) dejó claro que publicar datos en internet, accesibles a un número indeterminado de personas, ya no es una actividad doméstica. Por eso los datos dejaron de ser visibles sin sesión.

Si los datos son de un **familiar**, conviene que esa persona sepa que se registran y esté de acuerdo.

## Quién puede ver los datos

La app separa **cuentas** (quién entra, con correo y contraseña) y **perfiles** (la persona cuyos datos se apuntan). Un perfil no tiene correo: se pueden llevar los datos de alguien que no usa la app.

- **Solo ven un perfil las cuentas que están en su lista de «Personas con acceso»**, con uno de estos permisos:

| En un perfil | Lector | Editor | Propietario |
|---|:---:|:---:|:---:|
| Ver mediciones, eventos, umbrales y medidas | ✅ | ✅ | ✅ |
| Ver las bases en casa y sus opciones ¹ | ✅ | ✅ | ✅ |
| Descargar y hacer informes ¹ | ✅ | ✅ | ✅ |
| Elegir sus propios avisos y probar el recordatorio ¹ | ✅ | ✅ | ✅ |
| Dejar el perfil | ✅ | ✅ | ✅ |
| Añadir, cambiar y borrar mediciones y eventos | ❌ | ✅ | ✅ |
| Cambiar umbrales ¹ y recordatorio ¹ | ❌ | ✅ | ✅ |
| Añadir, ajustar y revocar bases en casa ¹ | ❌ | ✅ | ✅ |
| Crear, cambiar y borrar plantillas de informe ¹ | ❌ | ✅ | ✅ |
| Elegir las medidas que se llevan | ❌ | ❌ | ✅ |
| Cambiar el nombre o borrar el perfil | ❌ | ❌ | ✅ |
| Dar, cambiar y quitar accesos | ❌ | ❌ | ✅ |

¹ Además, la cuenta tiene que tener activada esa parte de la app (módulo).
- **Solo el propietario da acceso**, y solo a cuentas que ya existen. Siempre queda al menos un propietario.
- **Si una cuenta pide un perfil al que no tiene acceso, la API responde que no existe** (404): ni siquiera se sabe que está ahí. Cada consulta filtra por perfil, también al editar o borrar, y hay tests que comprueban que una cuenta no puede leer, cambiar ni borrar nada de un perfil ajeno.
- **Correos**: en «Personas con acceso» solo el propietario ve el correo completo de todos (lo necesita para dar acceso). Editores y lectores ven el nombre de las demás cuentas o, si no tienen nombre, su correo con la mitad oculta (`a•••@gmail.com`); su propio correo, siempre.
- **Avisos**: cada cuenta elige de qué perfiles recibe alertas y recordatorios. Al recibir acceso a un perfil empiezan desactivados.

### El administrador

El administrador gestiona **las cuentas**, no los datos de salud:

- **Puede**: crear cuentas (con una contraseña temporal que caduca a los 7 días y hay que cambiar al entrar), restablecer contraseñas, desactivar cuentas (se cierran sus sesiones al momento), dar o quitar el permiso de administrador y activar o desactivar partes de la app (módulos) de cada cuenta.
- **No puede**: ver los perfiles ni los datos de nadie que no se los haya compartido, ni darse acceso a un perfil ajeno. De cada cuenta solo ve el correo, el nombre, el último acceso y sus módulos. Ser administrador no abre ningún perfil: la API no tiene ninguna excepción para él.
- Su permiso se comprueba en la base de datos en cada petición: quitárselo surte efecto al momento.

### Quitar un acceso

- **El propietario** quita a cualquiera desde «Personas con acceso»; **cualquiera** puede dejar un perfil con «Dejar el perfil». Desde ese momento la API le niega los datos, y deja de recibir sus avisos.
- **El administrador** puede desactivar una cuenta: no puede entrar y sus sesiones dejan de valer. Sus perfiles y datos no se borran.
- **Borrar un perfil entero** (por ejemplo, si un familiar deja de usar la app): `npm run profile -- delete <id> --yes` en `api-app`. Antes guarda una copia de ese perfil en `api-app/backups/`; `npm run profile -- export <id>` solo exporta.

### El límite técnico

Todo lo anterior lo garantizan la web y la API. **Quien tenga acceso directo a la base de datos (Supabase) o a las copias de seguridad puede verlo todo**: hoy, la persona que mantiene la app. No es algo que permita la app, sino el acceso técnico al servidor. Por eso las copias van cifradas y las claves de la base de datos no se comparten.

## Qué datos se guardan de un perfil

Mediciones (tensión, pulso, oxígeno, CA-125, peso y, si se activan, glucosa, HbA1c, temperatura y composición corporal: grasa, músculo, agua y metabolismo basal), eventos y notas. Cada perfil puede además **crear medidas propias** (colesterol, dolor…) y sus propios tipos de evento, contextos y lugares: sus nombres, rangos y valores son datos del perfil, con los mismos permisos que el resto y dentro de las copias de seguridad. Conviene no poner en esos nombres más de lo necesario, porque salen en los informes, las exportaciones y los avisos.

El nombre de una **plantilla de informe** también puede decir algo de la salud: se guarda con el perfil, sale como título del informe y no aparece en la dirección de la página.

## Dispositivos de medida

Si al apuntar un registro se lee un valor de un dispositivo Bluetooth (pulso, tensión, oxígeno, glucosa o temperatura; MEJORAS-21), se guarda que ese valor vino de un dispositivo y **el nombre con el que se anuncia** (por ejemplo, «H6M 123»), no su identificador Bluetooth. Los datos van del dispositivo a la web y de la web a la API, sin pasar por la app ni la nube del fabricante.

Se guarda valor por valor: lo escrito o corregido a mano no lleva ningún dispositivo. Tampoco lo que se lee al editar un registro ya guardado.

## Subir un análisis en PDF

- **El PDF se lee en tu dispositivo.** No se sube, no se guarda y no lo ve ningún servicio externo.
- **El nombre y los demás datos personales del PDF** no se enseñan ni se guardan, tampoco el nombre del archivo.
- **Solo se envía lo que marcas**: los valores, la fecha y la hora, y las medidas nuevas que elijas, con su unidad y sus avisos. Lo demás se olvida al salir de la pantalla.
- El registro queda señalado como venido de un análisis, con los mismos permisos que el resto.

## La base en casa

Una base (MEJORAS-11) envía mediciones a **un solo perfil** con su propio token, no con tu contraseña. Con él solo puede enviar mediciones y leer los umbrales, las medidas y las opciones de vigilancia de ese perfil: **no puede leer el historial**, ni borrar nada, ni ver otros perfiles. Del token solo se guarda su huella (hash). Si se pierde la base, se revoca y deja de valer al momento. Se guardan también el nombre que le pongas, cuándo se conectó por última vez y la batería de los dispositivos. Para poder elegirla en la web, la base envía además el nombre, la dirección Bluetooth y el tipo de los dispositivos de salud que ve cerca (bandas de pulso, tensiómetros, pulsioxímetros, básculas, glucómetros y termómetros; ni móviles ni auriculares); de esa lista se guarda solo la última, además de los dispositivos que se hayan añadido. Para cambiar su wifi o volver a enlazarla, la base abre una red propia cifrada, «Vitalai base».

Son dos contraseñas distintas:

- **La de la red de la base** sí se guarda en Vitalai, sin cifrar aparte: la base la envía para que la web pueda enseñarla, solo a propietarios y editores. Es siempre la misma. Sirve para entrar en la página de la base estando cerca y con su red abierta, no para ver datos de salud.
- **La de la wifi de casa** se guarda solo en la base, nunca en Vitalai.

**Una placa ESP32 puede hacer de base** (MEJORAS-33) con las mismas limitaciones. Guarda en su memoria, **sin cifrar**, la clave de la wifi, su token y las mediciones que falten por enviar: quien la tenga en la mano podría leerlos. Si se pierde, hay que borrar la base en la web y cambiar la clave de la wifi. Al prepararla desde la web por el cable, la clave de la wifi va del navegador a la placa, sin pasar por Vitalai. Las versiones nuevas las descarga de GitHub, sin enviar ningún dato del perfil.

**Un móvil Android puede hacer de base** (MEJORAS-31) con las mismas limitaciones. Guarda en el propio móvil su token (cifrado con el almacén de claves de Android), la última configuración del perfil y las mediciones que falten por enviar; no entra en las copias de seguridad de Android, y todo se borra al desvincularlo. El pulso en directo solo se ve con la app abierta, no en la pantalla de bloqueo. No pide la ubicación. Además de con Vitalai, solo se conecta una vez al día a `vitalai.cat` para saber si hay una versión nueva, sin enviar ningún dato del perfil; la descarga de la app la sirve GitHub.

## La huella

Entrar con huella es **opcional**.

- **La huella o la cara no salen del dispositivo** ni la app las ve: las comprueba el sistema del móvil o del ordenador, que responde firmando con una clave que tampoco sale de él (o de tu llavero de Apple o Google, si sincronizas).
- **Se guarda** por cada dispositivo: la clave **pública** (no sirve para entrar), su identificador, un nombre como «Android · Chrome», la fecha de alta y la del último uso. Va en las copias de seguridad y se borra con la cuenta.
- **Activarla pide la contraseña.** Cada cuenta ve y quita sus dispositivos; el administrador solo ve cuántos tiene cada una.
- **En el dispositivo** se apunta qué cuentas la tienen activada allí (identificadores internos, ni correo ni nombre). El bloqueo solo le sale a la cuenta que la activó.
- **«Entrar con contraseña»** en la pantalla de bloqueo cierra la sesión solo en ese dispositivo. «Cerrar sesión» del menú, en todos.
- **Si quitas una huella desde otro dispositivo**, el que la tenía se entera al abrir la app con conexión: si está bloqueado, cierra su sesión y pide la contraseña. Sin conexión sigue pidiendo la huella. Si has perdido un móvil, además de quitar la huella **cambia tu contraseña** (o que el administrador la restablezca): eso cierra sus sesiones.
- **Desactivar una cuenta o restablecer su contraseña** desde la administración borra sus huellas. Cerrar sesión o cambiar la propia contraseña, no.
- **El bloqueo al abrir la app es una pantalla, no un cifrado**: protege de quien coja el dispositivo desbloqueado. Los datos guardados para usar sin conexión siguen en él; la primera protección es el bloqueo del propio móvil.
- **Cualquier huella registrada en el dispositivo sirve**, también la de otra persona si la tiene dada de alta en él.

## Medidas aplicadas

Aunque el RGPD no se aplique por la exclusión doméstica, la app sigue las medidas que pediría para datos de salud (art. 32: seguridad adecuada al riesgo):

| Medida | Cómo |
|---|---|
| Acceso solo con sesión | Sin sesión, la web solo muestra el login y la API rechaza cualquier lectura (401). |
| Datos en la UE | Base de datos en Frankfurt (Supabase `eu-central-1`) y funciones de Vercel en Frankfurt (`fra1`). |
| Cifrado en tránsito | Todo por HTTPS, con HSTS. |
| Cifrado en reposo | Supabase cifra la base de datos y las copias. |
| Sesión protegida | Token en cookie `httpOnly` (el navegador no puede leerlo) y renovación automática, como mucho 90 días desde que se entró. Cerrar sesión o cambiar la contraseña anula el token en los demás dispositivos. |
| Límite de intentos | 10 intentos de inicio de sesión por minuto por IP y 5 por correo (se guarda su hash, no el correo). También se limitan los cambios de contraseña y las peticiones de las bases. |
| Cuentas | Sin registro abierto: las crea el administrador. Las cuentas desactivadas no pueden entrar ni renovar la sesión. |
| Contraseña | Guardada con bcrypt, nunca en claro. Las temporales caducan a los 7 días y hay que cambiarlas al entrar. |
| Acceso por perfil | Cada cuenta solo ve los perfiles que le han compartido (ver «Quién puede ver los datos»). |
| Mínimo en el dispositivo | Al cerrar sesión se borran las páginas guardadas y los registros pendientes. Si la sesión caduca sola, las páginas se borran al llegar al login (con conexión) y los pendientes se conservan para enviarlos. Sin conexión, la última página guardada sigue disponible. Cada perfil se guarda por separado (va en la dirección), y los pendientes de una cuenta no se muestran ni se envían si entra otra en ese dispositivo. |
| Registros sin datos de salud | Los logs de errores no incluyen el contenido de las peticiones, ni los mensajes de la base de datos que citan valores. |
| Sin terceros | Sin servicios externos de analítica ni de errores. |
| No indexable | `robots.txt` y etiqueta `noindex`: los buscadores no la indexan. |
| Copias de seguridad | `npm run backup` (ver README), cifradas si se guardan fuera del equipo. Guardarlas en un lugar seguro. |
| Notificaciones | El texto viaja cifrado de extremo a extremo hasta el dispositivo (Web Push). |

## Si algún día la app se ofrece a otras personas

Entonces el RGPD se aplica entero, y haría falta, como mínimo:

1. **Base legal**: consentimiento **explícito** de cada usuario para sus datos de salud (art. 9.2.a), que pueda retirar.
2. **Información**: política de privacidad clara (quién es el responsable, para qué, cuánto tiempo, derechos).
3. **Derechos**: poder ver, corregir, exportar (ya existe el JSON) y **borrar** todos los datos de cada usuario (borrar un perfil ya se hace desde la app; borrar una cuenta entera, no).
4. **Encargados del tratamiento**: firmar el acuerdo de tratamiento de datos (DPA) de Vercel y Supabase.
5. **Registro de actividades de tratamiento** (art. 30).
6. **Evaluación de impacto** (EIPD, art. 35): obligatoria en la práctica para datos de salud a cierta escala.
7. **Brechas de seguridad**: procedimiento para notificar a la AEPD en 72 horas (art. 33).
8. ~~Separar los datos por usuario~~: hecho con los perfiles (cada consulta filtra por perfil y por acceso).
9. **Cifrado de los datos en la base**: planificado y aplazado ([MEJORAS-28.md](MEJORAS-28.md)). Hay que hacerlo antes de que entre alguien de fuera.
10. Si se presenta como herramienta que ayuda a diagnosticar o tratar, podría ser un **producto sanitario** (Reglamento (UE) 2017/745), con requisitos propios.
