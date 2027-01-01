# movil-app — el móvil como base (MEJORAS-31)

App de Android que hace de base: lee los dispositivos añadidos en la web, vigila el pulso y lo envía todo a Vitalai, también con la pantalla apagada. Va por la **fase 4**.

Lee lo mismo que la Raspberry, con el formato Bluetooth estándar, varios a la vez: bandas de pulso, tensiómetros, pulsioxímetros, básculas (también de composición corporal), glucómetros y termómetros. La banda queda conectada; los demás se conectan al medir. **Solo la banda está probada con un dispositivo real**; el resto, con datos de ejemplo. Muchos modelos usan un sistema propio del fabricante y no funcionarán. Un pulsioxímetro que se deja puesto se guarda cada cierto rato, como en la Raspberry.

## Compilar e instalar

Hace falta Java 17 y el SDK de Android (plataforma 35). La ruta del SDK va en `local.properties`, que no se sube.

```sh
./gradlew testDebugUnitTest assembleDebug lintDebug
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

Los tests usan `base-app/tests/data/vigilancia.json`: el móvil y la Raspberry tienen que vigilar igual. Los de la conexión (`LinkTest`, `BandServiceTest`) usan [Robolectric](https://robolectric.org), un Android simulado: no hace falta móvil ni emulador. La primera vez descarga unos 300 MB.

## Usarla

1. Instala la app (se descarga de `https://vitalai.cat/movil/vitalai.apk` o desde la web, en la ventana del código y en cada base de móvil) y ábrela: «Dar permisos» y «No ahorrar batería».
2. En la web, en el perfil de la persona a la que se mide: Ajustes → Bases → «Nueva base» → «Móvil». Desde el mismo Android, «Abrir la app» pone el código; si no, escríbelo. Toca «Emparejar».
3. Ponte o enciende el dispositivo (en un tensiómetro o una báscula, mídete). En un par de minutos sale en esa base, en la web: añádelo. Los siguientes aparecen solos en la app.
4. En el móvil, permite que la app funcione en segundo plano y que se inicie sola (en realme: ajustes de la app → uso de batería), y bloquéala en las apps recientes.

**Si hay una Raspberry:** muchos dispositivos admiten una sola conexión, así que lo lee la base que se conecte primero.

«Pausar» suelta el dispositivo, para usarlo con otra app. «Desvincular» olvida el código de este móvil; quita además la base en la web.

**Si reinstalas la app o cambias de móvil:** en la web, el botón «Volver a enlazar» de esa base da un código nuevo. Se conservan el nombre, los dispositivos y el historial, y el móvil anterior deja de enviar.

## Publicar una versión

La app se descarga de `https://vitalai.cat/movil/vitalai.apk`, que lleva al `vitalai.apk` de la **última release** de GitHub: toda release tiene que llevarlo.

**Una sola vez, la clave de firma** (fuera del repositorio; guarda una copia del archivo y de la contraseña: sin ellos no se puede actualizar la app instalada):

```sh
keytool -genkeypair -v -keystore C:/claves/vitalai.jks -alias vitalai -keyalg RSA -keysize 4096 -validity 10000
```

Y `movil-app/keystore.properties` (no se sube):

```properties
storeFile=C:/claves/vitalai.jks
storePassword=…
keyAlias=vitalai
keyPassword=…
```

**Cada versión:**

1. Sube `versionCode` y `versionName` en `app/build.gradle.kts`.
2. `./gradlew clean testDebugUnitTest assembleRelease`
3. `cp app/build/outputs/apk/release/app-release.apk vitalai.apk` y `gh release create movil-v0.7 vitalai.apk --title "Móvil 0.7" --latest`
4. Pon la misma versión en `web-app/public/movil/version.json` y publica la web: la app avisa en un día.
5. Comprobar lo publicado, no lo compilado: tiene que decir la versión nueva. Si no, quien la instale verá siempre el aviso de actualizar.

   ```sh
   curl -sL -o publicada.apk https://vitalai.cat/movil/vitalai.apk
   "$LOCALAPPDATA/Android/Sdk/build-tools/36.0.0/aapt2.exe" dump badging publicada.apk | head -1
   ```

Quien tenga instalada la versión de desarrollo (firmada de otra forma) tiene que desinstalarla y volver a emparejar.
