# Mejoras — trigésima tercera revisión: la base en una placa ESP32

Objetivo: que una placa ESP32-S3 de unos 7,50 € haga **lo mismo que la Raspberry**: leer los dispositivos, vigilar el pulso y enviar las mediciones. Y saber si aguanta semanas sin fallar.

**Estado (2 ene 2027):** programa escrito en [esp32-app](esp32-app/README.md), versión 0.1.3. Compila y su lógica da los mismos resultados que la de la Raspberry en 63 833 casos; la CI lo comprueba. **Probado en una placa:** lee el pulso, una lectura por segundo, lo envía a la web y se enlaza por el cable o desde un móvil. Faltan las pruebas de que no pierde nada y los siete días.

```
Dispositivos ──Bluetooth──► Placa ESP32 ──wifi──► API ──► perfil ──► web
                                                    └──► aviso al móvil
```

La Raspberry sigue siendo la base de casa: su programa no se toca. Se usa una placa; la otra queda de repuesto.

---

## 1. La placa

ESP32-S3-DevKitC-1 (clon) con módulo WROOM-1 **N16R8**: 2 núcleos, 16 MB de almacenamiento, 8 MB de PSRAM y antena integrada.

| | Raspberry Pi Zero 2 W | ESP32-S3 |
|---|---|---|
| Sistema | Linux | Ninguno: solo nuestro programa |
| Programa | Python | C++ |
| Tarjeta SD | Sí, y puede estropearse con un corte de luz | No lleva |
| Entrar desde fuera | SSH y Pi Connect | No se puede |
| Wifi y Bluetooth | 2,4 GHz | 2,4 GHz, **por turnos con la misma antena** |

Lo último es lo que más dudas da, y solo se aclara con la placa delante.

## 2. Qué hace

| Pieza | Estado |
|---|---|
| Banda, tensiómetro, pulsioxímetro, báscula, glucómetro y termómetro | Escrito |
| Vigilancia del pulso con los umbrales del perfil | Escrito, igual que en la Raspberry |
| Cola sin internet, que aguanta un corte de luz | Escrito y probado en el ordenador |
| Red «Vitalai base» para cambiar la wifi o enlazarla desde el móvil | Escrito. La página es idéntica |
| Actualizarse y reiniciarse desde la web, y volver atrás si falla | Escrito |
| Enlazarla con el código de «Nueva base» | Escrito, por el cable USB o desde un móvil |

**La API y la web no cambian**: la placa usa las mismas llamadas que la Raspberry.

## 3. Seguridad

- **Se comprueba siempre quién es el servidor**, con la lista de autoridades que trae Espressif. Sin eso, el token podría acabar en otras manos.
- **La clave de la wifi y el token no van nunca al código ni al repositorio**, que es público. Se escriben por el cable y no salen en los mensajes.
- **Quien tenga la placa en la mano podría leerlos**, como con la tarjeta de la Raspberry. Cifrar su memoria no tiene vuelta atrás: se decide si la placa se queda.

## 4. Cómo se prueba sin mezclar datos

- **Un perfil aparte, «Pruebas»**, creado desde la web: si algo falla, no ensucia el historial de verdad. Al terminar se borra, y con él sus datos y su base.
- **Con la banda de verdad.** Solo admite una conexión: durante cada prueba hay que quitarla de la Raspberry en Ajustes → Bases, y volver a añadirla al acabar. El móvil tampoco puede estar usándola.
- **Mientras tanto, la Raspberry no vigila el pulso**, y esas mediciones quedan en «Pruebas».

## 5. Pruebas con la placa

### El primer día

- [ ] Las dos placas son ESP32-S3 con 16 MB y 8 MB de PSRAM, y ven la wifi de casa desde donde iría la base. Si no, se devuelven. *Las dos comprobadas junto al ordenador; falta verla desde el sitio definitivo.*
- [x] Se graba el programa, se pone la wifi y se enlaza.
- [x] El pulso de la banda sale en «Pruebas» con su hora correcta. En 5 minutos, 320 lecturas de 320.
- [ ] Con un servidor de certificado falso, no envía nada.

### Que no pierda nada

| Prueba | Tiene que |
|---|---|
| Una hora sin wifi | Seguir leyendo y enviarlo todo al volver |
| Desenchufarla con mediciones en la cola | ✅ Arrancar y seguir sola al volver la corriente. Falta: con mediciones en la cola, enviarlas al arrancar |
| Quitarse la banda 10 minutos | Reconectarse sola |
| Bajar el umbral de «Pruebas» por debajo del pulso en reposo, 5 minutos | Un aviso, como la Raspberry |
| Reiniciarla desde la web | ✅ Volver sola |
| Cambiar la wifi desde el móvil | ✅ Abrir su red y su página. Falta: conectarse a la nueva; con la contraseña mal, decirlo y conservar la de antes |
| Actualizarla desde la web | ✅ Quedarse con la nueva (de la 0.1.0 a la 0.1.1, sin cable). Falta: si no arranca, volver a la anterior y contarlo |
| Borrar la base en la web | Dejar de enviar, sin reiniciarse en bucle, y abrir su red para enlazarla |
| Enlazarla desde un móvil, sin cable | ✅ Enlazarse. Falta: comprobar los dos casos, con la wifi que tiene y sin ninguna; con un código mal, decirlo y dejar repetir |
| Enlazarla por el cable con su red abierta | Cerrarla, volver a la wifi y enlazarse |

### Siete días seguidos

Con su cargador, donde iría la base. La banda, cuando apetezca llevarla: al menos una noche entera y varios ratos de día. El resto del tiempo la placa sigue buscándola, que también es parte de la prueba.

| Se mide (`estado`) | Se acepta |
|---|---|
| Mediciones perdidas | Ninguna |
| Reinicios por fallo | Ninguno |
| Memoria libre mínima | Estable: no baja día a día |
| Lecturas con la banda puesta y cerca (una por segundo) | 95 % o más |

## 6. Decisión al terminar

| Resultado | Qué se hace |
|---|---|
| Cumple todo | Se queda como tercera opción de base, con lo del punto 7 |
| Pierde lecturas de Bluetooth | Se ajustan los turnos de wifi y Bluetooth, y se repite una vez |
| Se queda sin memoria o se reinicia | Se deja. Las bases siguen siendo Raspberry y móvil |

## 7. Si se queda

- ✅ **Hecho:** «Nueva base» lleva un bloque por placa, **Raspberry** y **ESP32**, con el mismo código. «Volver a enlazar» ya sabe qué es la base: enseña directamente el código y solo sus pasos. «Placa» tiene un icono propio, distinto del de cada una. Cada base dice qué es, con el suyo: la placa lo manda en `software.platform: "esp32"`, y **la API se publica antes**, porque rechaza lo que no conoce.
- ✅ **Hecho:** un trabajo en la CI la compila y la compara con la Raspberry.
- ✅ **Hecho:** las versiones se publican en GitHub (*release* `esp32`). El botón «Actualizar» funciona: probado de la 0.1.0 a la 0.1.1. La web no dice «Al día» de una ESP32: la placa no cuenta si ha podido mirar si hay otra.
- ✅ **Hecho:** una ESP32 se prepara **desde la web**, con la placa en el USB de un ordenador con Chrome o Edge: «Instalar» le graba el programa, pide la wifi y la enlaza, sin consola ni órdenes. Probado con la placa de repuesto, vacía: instalar, wifi y enlazar. **La 0.1.2 se publica antes que la web**, con un archivo más: `esp32-completo.bin`.
- ✅ **Hecho (0.1.3) y probado en la placa:** volver a enlazarla **desde un móvil**, sin ordenador, para una base en casa de alguien que no lo tiene. La contraseña de su red deja de salir del enlace y pasa a ser siempre la misma, para la etiqueta de la caja; las placas ya enlazadas se quedan con la que tenían. La Raspberry, igual. **La API se publica antes que las bases**, porque rechaza lo que no conoce (`software.networkPassword`).
- ✅ **Hecho:** [PRIVACIDAD.md](PRIVACIDAD.md) cuenta qué guarda la placa. La caja ya está: de plástico, redonda, con tiras de nylon.

**El coste de fondo:** es un tercer programa de base que mantener, además del de Python y el de Android. Con una sola base en casa no compensa; con varias, puede que sí.

## 8. Qué te toca a ti

- [ ] Un cable USB-C **de datos** (algunos solo cargan) y un cargador de móvil.
- [ ] Crear en la web el perfil «Pruebas».
- [ ] Conectar la placa al ordenador.
- [ ] Escribir tú la clave de la wifi y el código de enlace.
- [ ] Quitar la banda de la Raspberry en la web antes de cada prueba, y volver a añadirla después.
