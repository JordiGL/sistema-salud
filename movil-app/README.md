# movil-app — el móvil como base (MEJORAS-31)

App de Android que hace de base: lee la banda añadida en la web, vigila el pulso y lo envía a Vitalai, también con la pantalla apagada. Va por la **fase 2**.

## Compilar e instalar

Hace falta Java 17 y el SDK de Android (plataforma 35). La ruta del SDK va en `local.properties`, que no se sube.

```sh
./gradlew testDebugUnitTest assembleDebug lintDebug
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

Los tests usan `base-app/tests/data/vigilancia.json`: el móvil y la Raspberry tienen que vigilar igual.

## Usarla

1. Instala la app y ábrela: «Dar permisos» y «No ahorrar batería».
2. En la web, en el perfil de quien lleva la banda: Ajustes → Bases → «Nueva base». Escribe el código en la app.
3. Ponte la banda. En menos de un minuto sale en esa base, en la web: añádela.
4. En el móvil, permite que la app funcione en segundo plano y que se inicie sola (en realme: ajustes de la app → uso de batería), y bloquéala en las apps recientes.

**Si hay una Raspberry:** muchas bandas admiten una sola conexión, así que la lee la base que se conecte primero.

«Pausar» suelta la banda, para usarla con otra app. «Desvincular» olvida el código de este móvil; quita además la base en la web.

Hasta la fase 3, en la web la base del móvil enseña botones que no hacen nada en él: wifi, «Actualizar» y «Reiniciar».
