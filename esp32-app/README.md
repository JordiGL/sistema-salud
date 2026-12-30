# Base de Vitalai para ESP32

El programa de la base para una placa **ESP32-S3-DevKitC-1 N16R8**. Hace lo mismo que el de la Raspberry ([base-app](../base-app/README.md)): lee los dispositivos añadidos en la web, vigila el pulso y envía las mediciones (MEJORAS-33).

**En pruebas** (MEJORAS-33): en una placa de verdad ya lee el pulso y lo envía. Su lógica da los mismos resultados que la de la Raspberry.

## Preparar la placa

En un ordenador con **Chrome o Edge** y un cable USB-C **de datos**, conectado al puerto marcado «COM» o «UART»:

1. En la web, Ajustes → Bases → **«Nueva base»** → Placa → **Crear código**.
2. En el bloque **ESP32**, **Instalar**, y elegir el puerto de la placa.

La web le graba el programa, pide la wifi (solo 2,4 GHz) y la enlaza. Se salta lo que la placa ya tenga, y volver a grabarla no borra ni la wifi ni las mediciones pendientes. Si no se deja grabar: mantener pulsado **BOOT**, pulsar **RST** y soltar los dos.

Después se añaden los dispositivos en la web, como con la Raspberry, y ya no hace falta el cable: basta un cargador de móvil.

## Compilarla y grabarla a mano

Solo para cambiar el programa.

1. **Instalar las herramientas**, una vez, en PowerShell. Necesitan Python, y la primera compilación tarda porque baja el compilador:

   ```powershell
   python -m venv $HOME\.platformio\penv
   & $HOME\.platformio\penv\Scripts\python.exe -m pip install https://github.com/pioarduino/platformio-core/archive/refs/tags/v6.2.2.zip
   ```

2. **Grabar** y abrir la consola (Git Bash, desde esta carpeta):

   ```sh
   sh compilar.sh -t upload -t monitor
   ```

3. Sin la web: `wifi` y después `enlazar K7MQ-3XPD`, con el código de «Nueva base». La contraseña no se ve al escribirla. Ctrl + C solo cierra la consola.

## Órdenes por el cable

| Orden | Qué hace |
|---|---|
| `estado` | Versión, wifi, cola, memoria libre y reinicios por fallo (sale también cada 10 minutos) |
| `wifi` | Pone otra wifi; las anteriores se conservan |
| `enlazar CODIGO` | La enlaza con la web |
| `reiniciar` | La reinicia |
| `borrar` | Borra la wifi, el enlace y lo que falte por enviar |

Las que empiezan por `@` (`@estado`, `@wifi {…}`, `@enlazar CODIGO`) son las de la web: responden con una línea `@{…}` ([board.ts](../web-app/src/lib/esp32/board.ts)).

## Día a día

Todo desde la web, igual que la Raspberry: dispositivos, cambiar la wifi (abre la red «Vitalai base»), reiniciar y actualizar.

La banda solo admite **una conexión a la vez**: quítala de la otra base antes de añadirla a esta.

## En qué se diferencia de la Raspberry

| | |
|---|---|
| Dispositivos conectados a la vez | 3 como mucho |
| Sin internet | Guarda 10 000 mediciones: con una banda, más de tres meses. Después se pierden las más antiguas |
| Entrar desde fuera | No se puede: no tiene SSH ni Pi Connect |
| Primera vez | Por el cable, porque su red «Vitalai base» no tiene contraseña hasta que se enlaza |
| Certificados | Comprueba quién es el servidor, pero no si el certificado ha caducado |

La clave de la wifi y el token se guardan en la placa **sin cifrar**: quien la tenga en la mano podría leerlos. El token solo sirve para enviar mediciones a un perfil y leer su configuración; si se pierde la placa, se borra la base en la web y se cambia la clave de la wifi.

## Publicar una versión

1. Subir `VERSION` en [src/version.h](src/version.h) y compilar.
2. Publicarla en su propia *release*, que **no** es la última (esa lleva la app de Android):

   ```sh
   cp .pio/build/base/firmware.bin esp32.bin                    # para actualizar
   cp .pio/build/base/firmware.factory.bin esp32-completo.bin   # para una placa nueva: lo graba la web
   echo '{"version":"0.1.0"}' > esp32.json
   gh release create esp32 esp32.bin esp32-completo.bin esp32.json --title "Base ESP32" --latest=false    # la primera vez
   gh release upload esp32 esp32.bin esp32-completo.bin esp32.json --clobber                              # las siguientes
   ```

Las placas la ven en un día como mucho, y se instala desde la web. Si la versión nueva no consigue hablar con la API en 15 minutos, la placa vuelve a la anterior.

## Tests

```sh
python tests/comparar.py
```

Mete los mismos datos en este programa y en el de la Raspberry y exige el mismo resultado: 52 157 casos entre paquetes Bluetooth, vigilancia, cola y la página de la wifi. Usa `g++` o, si no hay, Docker. **Si se cambia algo en `base-app`, hay que cambiarlo aquí**: esta prueba lo avisa.

La lógica está en `lib/vital`, sin nada de la placa; el Bluetooth, la wifi y la API, en `src`.
