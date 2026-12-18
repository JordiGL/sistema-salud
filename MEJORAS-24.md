# Mejoras — vigésimo cuarta revisión: accesibilidad (WCAG 2.1 AA)

Objetivo: que la web cumpla la WCAG 2.1 nivel AA, para que la puedan usar personas con poca visión, que solo usan el teclado o que usan un lector de pantalla o el control por voz.

**Punto de partida (18 dic 2026):** la web casi cumple. Fallan cinco cosas concretas, todas con arreglo pequeño.

**Cómo se ha revisado:**
- **Escaneo automático** con axe-core (reglas WCAG 2.0, 2.1 y 2.2 AA) de 16 pantallas: login, Registros, formulario nuevo, las 5 gráficas, las 6 pestañas de Ajustes, informe y cambiar contraseña. Cada una en tema claro y oscuro y en escritorio y móvil: 64 combinaciones.
- **Teclado:** recorrido con el tabulador por Registros, la gráfica de pulso, Umbrales y Apariencia, mirando que el foco se vea.
- **Reflujo:** las pantallas principales a 320 px de ancho, que equivale a verlas al 400 % de zoom.

**Qué no se ha revisado:** lectores de pantalla reales (NVDA, TalkBack, VoiceOver), la versión en catalán y las ventanas abiertas, salvo la de la base. Ver el punto 7.

---

## 1. Ampliar con dos dedos

- **Problema:** la página declara `maximum-scale=1` (`app/[locale]/layout.tsx`, `generateViewport`). En Android no se puede ampliar con dos dedos.
- **Criterio:** 1.4.4 Cambio de tamaño del texto. **Grave:** es lo primero que usa alguien con poca visión.
- **Arreglo:** quitar `maximumScale`. Ese ajuste suele estar para que el iPhone no amplíe solo al tocar un campo. Eso no pasa si los campos tienen letra de 16 px o más. Comprobar que la tienen en el móvil.

## 2. Contraste del texto

Mínimo 4,5:1 para texto normal (1.4.3).

| Elemento | Tema | Ahora | Arreglo |
|---|---|---|---|
| Título «MENÚ» del menú lateral (`text-muted-foreground/70`) | Claro | 2,99:1 | Quitar el `/70`: `muted-foreground` ya cumple |
| El mismo | Oscuro | 3,91:1 | Igual |
| Texto de los desplegables vacíos («Contexto General», «¿Dónde?») | Claro | 2,06:1 | El mismo color que el texto de ayuda de los demás campos |
| El mismo | Oscuro | 2,65:1 | Igual |
| Insignia «Administrador» en Ajustes → Cuenta (`text-primary` sobre la tarjeta) | Oscuro | 3,29:1 | Un tono más claro del color principal en oscuro, o el texto en `foreground` y solo el icono en color |

- Hay que comprobarlo con los ocho colores de Apariencia, no solo con el azul: el color principal lo elige cada uno.
- **Gravedad:** importante.

## 3. Las gráficas

- **Problema:** Recharts hace la gráfica enfocable con el tabulador (`role="application"`), pero sin nombre y sin foco visible. Un lector de pantalla dice «aplicación» y nada más, y quien usa el teclado no sabe dónde está.
- **Criterios:** 1.1.1 Contenido no textual, 2.4.7 Foco visible y 4.1.2 Nombre, función, valor. **Importante.**
- **Arreglo:**
  - **Nombre** con lo que muestra: «Gráfica de pulso, del 10 al 17 de dic. Media 72, mínimo 58, máximo 96».
  - **Anillo de foco**, como el resto de botones.
  - Los mismos datos ya están en texto en Registros y en el resumen de la gráfica, así que no hace falta una tabla aparte.

## 4. Tablas que se desplazan de lado

- **Problema:** en el móvil, la tabla de la gráfica de tensión, la de oxígeno y las del informe se desplazan de lado, pero con el teclado no se puede: la zona no es enfocable.
- **Criterio:** 2.1.1 Teclado. **Menor.**
- **Arreglo:** en el contenedor que se desplaza (`components/ui/table.tsx`), `tabIndex={0}`, `role="region"` y un nombre (el de la tabla). Así se desplaza con las flechas.

## 5. Botones ES / CA

- **Problema:** se ve «ES», pero el nombre que oye el lector es «Castellano». Quien usa control por voz y dice «pulsa ES» no lo encuentra.
- **Criterio:** 2.5.3 Etiqueta en el nombre. **Menor.**
- **Arreglo:** que el nombre empiece por lo que se ve, «ES, Castellano» y «CA, Català». Igual en el selector de la página de la base (`wifi_page.py`).

## 6. Lo que ya cumple

- **Teclado:** todo se alcanza con el tabulador y el foco se ve en todos los elementos, salvo en la gráfica (punto 3).
- **Reflujo:** a 320 px no hay desplazamiento horizontal en ninguna pantalla.
- **Formularios:** los campos tienen etiqueta y los errores se anuncian (`aria-invalid` y `role="alert"`).
- **Estados de las mediciones:** no dependen solo del color. Las celdas en alerta llevan «Alerta:» para lectores de pantalla.
- **Ventanas:** son de Radix: retienen el foco y se cierran con Escape (MODALES.md).
- **Idioma:** la página declara su idioma (`lang`).
- **Animaciones:** se respeta la opción del sistema de reducir movimiento (ANIMACIONES.md).
- **Avisos** (toasts): se anuncian solos.

## 7. Qué falta probar

1. **Lector de pantalla real:** TalkBack en Android y NVDA en Windows. Recorrer: entrar, apuntar un registro, ver la gráfica y cambiar un umbral.
2. **Las ventanas** (editar y borrar registro, añadir dispositivo, opciones de la base…) con axe-core, abiertas.
3. **En catalán**, sobre todo los nombres de botones de icono.
4. **Prueba automática fija:** que el escaneo de axe-core sea un test de e2e. Así la CI avisa si algo nuevo rompe la accesibilidad. axe-core ya está en `node_modules` como dependencia de otra librería; habría que añadirlo al proyecto (`@axe-core/playwright`).

## 8. Fases

1. **Puntos 1, 2, 4 y 5:** hecha (18 dic). Cambios pequeños de estilo y de atributos.
2. **Punto 3:** hecha (18 dic). La gráfica se llama «Gráfica: Pulso» (o el nombre de sus series) y se ve el foco.
3. **Punto 7.4:** hecha (18 dic). `e2e/accesibilidad.spec.ts` pasa axe-core (`axe-core` es ya dependencia de desarrollo) por las 16 pantallas, en claro a 1280 px y en oscuro a 390 px, y la CI falla si aparece cualquier problema. Con tres pruebas más: nombre y foco de la gráfica, zonas con desplazamiento y botones de idioma.
4. **Puntos 7.1 a 7.3:** pendiente, a mano.

## 9. Lo que se hizo

- **Ampliar:** quitado `maximumScale`.
- **Contraste:** «MENÚ» y el código del error sin la transparencia; el texto de los desplegables vacíos en el color de ayuda normal (sigue en cursiva); la insignia «Administrador» en el color del texto, no del color principal.
- **Gráficas:** `title` en el SVG y anillo de foco (`outline-solid`, porque `outline-none` de Tailwind v4 fija el estilo a `none`).
- **Tablas:** la zona con desplazamiento es una región con nombre y `tabIndex=0`. En el historial («Tabla de registros») y en el informe (resumen y fuera de rango).
- **Idioma:** «ES, Castellano» y «CA, Català». Solo en los selectores con texto visible; los de iconos (tema) no cambian.
- **Sin comprobar todavía:** el contraste con los ocho colores de Apariencia (el escaneo usa el azul por defecto).
