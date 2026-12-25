# Mejoras — trigésima primera revisión: el móvil como base

Objetivo: que un móvil Android haga lo mismo que la Raspberry, también **fuera de casa**: leer el dispositivo de pulso todo el día con la pantalla apagada, vigilar el pulso y enviar las mediciones.

**Estado (25 dic 2026):** fases 1 a 3 hechas y publicadas: la app **Vitalai Base** 0.3 se descarga desde vitalai.cat, está instalada y emparejada en un realme 8 (Android 13). **Falta probarla durante horas con la pantalla apagada.** Lo pendiente, en el punto 14.

```
Dispositivo (Bluetooth) ──► Vitalai Base (móvil) ──► API ──► perfil ──► web
                                                  └──► aviso al móvil
```

La web sigue siendo Vitalai. La app solo hace de **puente**: no enseña el historial ni los ajustes.

---

## 1. Por qué una app

| Opción | Lee con la pantalla apagada | Veredicto |
|---|---|---|
| La web, también instalada | No: el navegador no lo permite | Se queda para medir en el momento (MEJORAS-21) |
| La web abierta con la pantalla siempre encendida | No, y se corta al cambiar de app | Descartada |
| Envolver la web en una app | Sí, pero la parte de Bluetooth hay que escribirla igual | Descartada: más piezas para lo mismo |
| **App puente** | Sí | **Elegida** |

Solo Android. Un iPhone necesitaría otra app.

## 2. Qué se aprovecha

**De la API, casi todo.** Para ella, el móvil es una base más:

| Pieza | Sirve tal cual |
|---|---|
| Alta con código (`POST /devices/pair`) | Sí |
| Umbrales, medidas y aparatos (`GET /devices/config`) | Sí |
| Envío por lotes sin duplicar (`POST /devices/metrics`) | Sí |
| «Sigo viva», batería y aparatos cercanos (`POST /devices/heartbeat`) | Sí, más un dato: que es un móvil |
| Avisos, con su pausa **por perfil** | Sí: con móvil y Raspberry a la vez no se avisa dos veces |

**De la base, las reglas, no el código.** Está en Python y la app irá en Kotlin. Se vuelven a escribir:
- `heart_rate.py`: leer el dato de pulso.
- `monitor.py`: medianas, historial y pulso fuera de rango.
- `store.py` y `api.py`: la cola y el envío.

Para que las dos vigilen igual, los tests de la app leen **el mismo archivo** que los de la base: `base-app/tests/data/vigilancia.json`. Se escribió pensando en esto.

**No hacen falta** la configuración de la wifi, «Actualizar», «Reiniciar» ni la espera a que se sincronice la hora.

## 3. Cómo se usa

1. Ajustes → Bases → «Nueva base». Sale el código y un selector **Raspberry | Móvil** que solo cambia las instrucciones. En un Android viene elegido «Móvil»; en un ordenador o un iPhone, «Raspberry».
2. «Móvil» → «Descargar la app» si no está instalada, y «Abrir la app» (solo en Android): se abre con el código puesto y se toca «Emparejar». También se puede escribir a mano.
3. La app pide los permisos: Bluetooth, notificaciones y no ahorrar batería.
4. El dispositivo se añade en la web, como con la Raspberry. La app lo busca y se conecta.
5. Queda una notificación fija con el estado.

**Pantallas de la app**, con el estilo de la web y su pantalla de inicio:
- **Principal:** un bloque «Dispositivo» (nombre, estado y lectura) y otro «Envío a Vitalai» (última conexión y mediciones por enviar). Debajo, **«Pausar»** y **«Desvincular»**. Si faltan permisos o hay versión nueva, lo dice arriba.
- **Opciones** (engranaje): idioma (automático, català, castellano) y tema (automático, claro, oscuro).

«Pausar» suelta el dispositivo. Hace falta para usarlo con otra app o con «Medir el pulso», porque uno conectado deja de verse.

## 4. La app por dentro

Carpeta nueva `movil-app/`. Kotlin, Android 12 o superior: desde esa versión, el Bluetooth no pide permiso de ubicación.

**Seguir viva** es lo difícil:
- **Servicio en primer plano** de tipo `connectedDevice`. Android 15 limita otros tipos a 6 horas al día, pero este no ([tiempos](https://developer.android.com/develop/background-work/services/fgs/timeout)).
- **Exención del ahorro de batería.** Sin ella, con el móvil quieto y la pantalla apagada, Android corta la red y duerme el procesador ([Doze](https://developer.android.com/training/monitoring-device-state/doze-standby)).
- **Vuelve a arrancar sola** al encender el móvil, al actualizarse la app y si Android la cierra. Una comprobación cada 15 minutos la levanta si no está.
- Si el usuario **fuerza la detención** en los ajustes del móvil, no puede volver sola: hay que abrirla.
- **Plan B**, si la marca la cierra igualmente: registrarla como app compañera del dispositivo (`CompanionDeviceManager`). Android la despierta cuando está cerca ([Bluetooth en segundo plano](https://developer.android.com/develop/connectivity/bluetooth/ble/background)).

**El dispositivo:**
- Una vez conocido, se deja una conexión pendiente (`autoConnect`) en vez de buscar sin parar. Al volver a tenerlo cerca se conecta solo y gasta menos.
- Solo se busca cuando falta algo por conectar, o con la app abierta. Con la pantalla apagada, Android exige filtrar la búsqueda por tipo de aparato.
- Conectado pero sin datos durante 60 s: se vuelve a conectar, como en la base.

**Los datos:**
- Cada medición se guarda primero en el móvil y luego se envía. Sin cobertura se acumulan.
- La configuración se guarda, para seguir vigilando sin internet.
- Si la API responde `401` (base revocada), la app para, borra el token y lo dice.

## 5. Cambios en la API y en la web

**API** (sin migración):
- El aviso admite `software.platform: "android"`. Se guarda en `device_software`, donde ya va la versión. Sin él, es una Raspberry.
- **Repetidas:** si dos bases del mismo perfil leen el mismo dispositivo, las del historial saldrían dobles. La segunda se da por recibida, pero no se guarda, si otra base ya guardó una de ese dispositivo en ese intervalo. Las que llevan `alert` se guardan siempre.
- Se publica **antes** que la app: la API rechaza los campos que no conoce.

**Web**, en Bases:
- «Nueva base» enseña el código en grande y el selector Raspberry | Móvil. Las dos opciones salen en todos los dispositivos. El código y la orden se copian con un botón dentro de su recuadro; abajo solo queda «Cerrar».
- Cada base lleva su icono: chip (Raspberry) o móvil. La de un móvil enseña su versión, sin wifi, «Actualizar» ni «Reiniciar». Quien solo puede mirar no sabe qué es cada base.
- Hay que leer antes MODALES.md, BOTONES.md y BLOQUES.md.

## 6. Móvil y Raspberry a la vez

- El dispositivo se añade en las dos bases. **Lo lee la que se conecte primero.** Al salir de casa, la Raspberry lo pierde y lo coge el móvil. Al volver, lo sigue teniendo el móvil hasta que lo suelte.
- Muchos dispositivos admiten **una sola conexión**. Es el caso de la TICKR FIT, según [Wahoo](https://support.wahoofitness.com/hc/en-us/articles/204281384). De la Coospo H6M no hay dato: se prueba en la fase 1.
- Al cambiar de base, la cuenta de «5 minutos fuera de rango» empieza de cero.

## 7. Instalar y actualizar

- **Decidido (25 dic 2026): la app se descarga desde vitalai.cat, sin Google Play de momento.**
- La dirección es fija, `https://vitalai.cat/movil/vitalai.apk`, y siempre da la última versión. El botón está en «Nueva base» → «Móvil».
- **El archivo no se guarda en el repositorio:** cada versión lo engordaría para siempre. Se sube como versión publicada en GitHub y vitalai.cat lo sirve desde ahí.
- **La primera vez**, Android pide permitir que el navegador instale apps. La web todavía no lo explica.
- **La clave de firma no va al repositorio, que es público.** Se guarda con copia: si se pierde, hay que desinstalar la app y volver a emparejar.
- La app mira una vez al día `https://vitalai.cat/movil/version.json` y avisa si hay una versión nueva. Android obliga a aceptar la instalación con un toque, y solo la admite si lleva la misma firma.
- **En 2027 hará falta un registro, no publicar.** Google exigirá que las apps de fuera de Play sean de un desarrollador verificado; ya pasa en cuatro países desde el 30 sep 2026 y [en 2027 llega al resto](https://developer.android.com/blog/posts/android-developer-verification-rolling-out-to-all-developers-on-play-console-and-android-developer-console). Con una cuenta de Play verificada basta con [registrar el nombre del paquete y la huella de la firma](https://support.google.com/googleplay/android-developer/answer/16761053?hl=en) en Play Console. Se hace una vez, sin subir la app a la tienda. **Enviado el 25 dic 2026, en revisión.**

## 8. Seguridad y privacidad

- El token solo permite enviar a un perfil y leer sus umbrales, como el de la Raspberry. Se guarda cifrado con el almacén de claves de Android y fuera de las copias de Google.
- El botón de la web abre **solo** nuestra app. El enlace solo rellena el código: hay que tocar «Emparejar», y si el móvil ya está emparejado no se hace caso. La dirección de la API va dentro de la app, nunca en el enlace.
- El pulso no sale en la pantalla de bloqueo ni en los registros del móvil.
- Móvil perdido: se revoca en la web, como cualquier base.
- Explicado en PRIVACIDAD.md, «La base en casa».

## 9. Por fases

| Fase | Qué | Se da por buena si |
|---|---|---|
| **1. Prueba** | App mínima: lee el dispositivo y cuenta las lecturas de cada minuto. Sin API | Pasa la prueba de abajo |
| **2. Base** | Emparejar, vigilar, cola, envío y «sigo viva». En la API, `platform` y repetidas | Un día entero de uso, dentro y fuera de casa |
| **3. Web e instalación** | «Móvil» en «Nueva base», descarga del APK firmado desde vitalai.cat, aviso de versión nueva y PRIVACIDAD.md | Alta desde cero sin usar el ordenador |
| **4. Más aparatos** | Tensiómetro, pulsioxímetro, báscula, glucómetro y termómetro | Mismos resultados que la base con los mismos datos |

**La prueba de la fase 1 decide si se sigue.** Dos noches con el dispositivo puesto, la pantalla apagada y el móvil **sin enchufar**, más un día de uso normal:
- al menos el **95 %** de los minutos con 20 lecturas válidas o más, que es lo que pide la vigilancia;
- ningún hueco de más de 5 minutos con el dispositivo cerca;
- se reconecta solo al alejarse y volver;
- la batería que gasta en una noche es asumible.

Si falla, se prueba el plan B del punto 4. Si también falla, se para: ese móvil no sirve de base.

## 10. Pruebas

- **App, sin móvil:** `vigilancia.json`, lectura del pulso, cola (aceptadas, rechazadas y sin conexión) y `401`.
- **API:** `platform`, y repetidas entre dos bases, también cuando llegan tarde por falta de cobertura.
- **Web:** e2e del alta con «Móvil» y de una base sin wifi, «Actualizar» ni «Reiniciar».
- **CI:** un trabajo nuevo que compila la app y pasa sus tests.
- **Con el dispositivo de verdad**, solo tú: todo lo de la fase 1.

## 11. Límites

- **No sustituye a una alarma médica.** Un móvil sin batería, sin cobertura o que cierre la app deja de vigilar.
- **Si se para, hoy se sabe tarde:** el aviso de base desconectada salta a las **24 horas** y viene apagado (punto 12.2).
- Sin cobertura, los avisos esperan. Los de hace más de 2 horas ya no se mandan.

## 12. Por decidir

1. **¿Qué móvil?** Resuelto: se ha probado en un realme 8 con Android 13. La app pide Android 12 o superior.
2. **¿Avisar antes de que un móvil deja de vigilar?** Propuesta: que la propia app avise si lleva 15 minutos sin poder leer por un fallo suyo (Bluetooth apagado o permiso quitado), y bajar las 24 horas a 2 en los móviles. Quitarse el dispositivo sigue sin avisar.
3. **¿Aviso en el propio móvil si el pulso sigue fuera de rango y no hay cobertura?** Propuesta: sí.
4. **¿Quién manda en casa si las dos ven el dispositivo?** Propuesta: la que se conecte primero. Dar prioridad a la Raspberry obligaría al móvil a soltarla para comprobarlo.

## 13. Cómo quedó

### Fase 2 (25 dic 2026)

- **API:** `software.platform: "android"` y las repetidas del historial: si otra base guardó ese dispositivo a menos del intervalo del historial (15 minutos), se da por recibida sin guardar. Sin migración.
- **App:** emparejar con código, vigilar (`Monitor.kt`, con los ejemplos de la base), cola en el móvil, «sigo viva», batería del dispositivo, pausar y desvincular. El dispositivo se añade en la web.
- **CI:** trabajo nuevo que compila, prueba y revisa la app.
- **Sin hacer, por estar sin decidir** (puntos 12.2 y 12.3): el aviso de la app cuando deja de vigilar y el aviso en el móvil sin cobertura.

### Fase 3 (25 dic 2026)

- **Web:** «Nueva base» con el código y Raspberry | Móvil; las bases de móvil llevan icono y versión, sin wifi, «Actualizar» ni «Reiniciar».
- **App 0.3:** se abre desde la web con el código, mira una vez al día si hay versión nueva y la avisa.
- **Descarga:** `/movil/vitalai.apk` lleva al APK de la última release de GitHub.
- **Descarga publicada:** release `movil-v0.3` firmada; instalada desde la web y emparejada.
- **Después de la fase 3:** la app pasa a llamarse **Vitalai Base**, con el logo y la pantalla de inicio de la web, bloques con cabecera y la pantalla de opciones.

## 14. Lo que falta

**Por comprobar**
- **Horas con la pantalla apagada y sin enchufar**, con el dispositivo puesto: sin huecos en Registros y con un gasto de batería asumible. Es lo que decide si el móvil sirve de base. Si la marca cierra la app, queda el plan B del punto 4.
- Móvil y Raspberry a la vez (punto 6).

**A mano**
- Guardar una copia de la clave de firma y su contraseña fuera del ordenador.
- Registro de `cat.vitalai.movil` y su huella en Play Console (punto 7): enviado el 25 dic 2026, **en revisión**.

**Por hacer**
- **Fase 4:** programada (tensiómetro, pulsioxímetro, báscula, glucómetro y termómetro, varios a la vez), versión 0.4. En el móvil, la banda conecta y envía datos (26 dic 2026); el resto de dispositivos, sin probar. Falta publicar la release.
- Explicar en la web el permiso para instalar la app (punto 7).

**Por decidir** (punto 12)
- Avisar cuando el móvil deja de vigilar y bajar de 24 a 2 horas el aviso de base desconectada. Con la fase 4 conviene más.
- Aviso en el propio móvil si no hay cobertura.

**Publicar una versión nueva:** [movil-app/README.md](movil-app/README.md).
