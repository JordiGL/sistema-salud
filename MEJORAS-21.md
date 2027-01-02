# Mejoras — vigésimo primera revisión: medir con aparatos Bluetooth desde el móvil

Objetivo: que la app lea los aparatos de medida por Bluetooth y rellene sola los valores, empezando por una banda de pecho (pulso) y siguiendo con un tensiómetro.

Para quien ya usa la app, el **móvil será la forma habitual** de medir con un aparato. La base de casa (MEJORAS-11) queda para quien no usa móvil, y aprovechará lo que se haga aquí.

```
Aparato (Bluetooth) ──► app en el móvil ──► formulario de nuevo registro ──► API (con tu sesión)
```

Aparato de prueba: banda **Coospo H6M**, con el perfil Bluetooth estándar de frecuencia cardiaca.

---

## 1. Cómo lee la app los aparatos

Con **Web Bluetooth**, desde la propia app instalada. No hace falta una app nativa.

**Límites que marcan el diseño:**
- **Solo en Chrome para Android**, y en Chrome o Edge del ordenador. En iPhone no existe. Allí el botón no aparece; para esas personas quedaría la base (MEJORAS-11) o, más adelante, una app nativa.
- **Solo con la app abierta y la pantalla encendida.** No lee en segundo plano.
- **Hay que tocar un botón para conectar.** El navegador obliga a elegir el aparato con un toque. Puede que haya que elegirlo cada vez (depende de la versión de Chrome): se comprobará en la fase 2 con tu móvil.
- Necesita HTTPS (ya lo tiene) y que la política de permisos no lo bloquee (la de `next.config.ts` no lo hace; se dejará explícito: `bluetooth=(self)`).

Por eso, en el móvil **no hay lectura continua**: cada vez es una **medición puntual**.

## 2. Medir el pulso con la banda

En **Nuevo registro → Medición**, un botón **«Medir con Bluetooth»** (icono de Bluetooth), solo si el navegador lo admite.

1. Te pones la banda y tocas el botón. El navegador muestra la lista de aparatos cercanos con pulso.
2. Al elegir la banda, una ventana enseña el **pulso en directo** y una cuenta atrás.
   - Las lecturas **sin contacto con la piel** se descartan (bits 1 y 2 del primer byte, según el estándar) y se avisa: «Ajusta la banda: no toca la piel».
   - Si en 10 segundos no llega ninguna lectura válida, se avisa y se puede reintentar.
3. A los **30 segundos** con lecturas válidas se calcula la **mediana** (resiste los picos sueltos mejor que la media) y la ventana se cierra.
4. El valor se escribe en el campo **Pulso** del formulario, con la marca «Bluetooth · Coospo H6M».
5. **Tú revisas y guardas** con el botón de siempre. Así se reutiliza todo lo que ya existe: validación, `clientId` contra duplicados, avisos fuera de rango y funcionamiento sin conexión.

Detalles:
- Se puede cancelar en cualquier momento; si se cancela, no se toca el formulario.
- Al terminar, la app **se desconecta** de la banda.
- Si cambias a mano el valor que ha puesto la banda, la medición pasa a ser manual (se quita la marca).
- La ventana sigue MODALES.md y ANIMACIONES.md. Con «reducir movimiento», sin animación del pulso.

## 3. De dónde viene cada medición

Para saber qué se ha medido con un aparato y cuál, en la API:

- `HealthMetric` pasa a tener:
  - `source`: `manual` (por defecto), `bluetooth` (medida con un aparato desde la app) o `device` (enviada por una base, MEJORAS-11).
  - `sourceName` opcional: el nombre del aparato («Coospo H6M»), tal como lo anuncia por Bluetooth y como mucho 60 caracteres.
- Con la sesión de una cuenta solo se aceptan `manual` y `bluetooth`. `device` queda reservado para el token de una base.
  - `sources` (desde el 2 de enero de 2027): qué aparato midió cada valor, `{ "glucose": "Contour" }`. Lo que no está se escribió a mano.
- Al **editar** un valor medido, ese pasa a estar escrito a mano y los demás conservan su aparato. Si no queda ninguno, la medición pasa a `manual`.
- Hace falta una migración, que lanzarías tú con `npx prisma migrate deploy`. Solo añade, así que se puede aplicar antes de desplegar.
- Se incluye en las copias de seguridad, en la restauración y en las exportaciones (CSV, XML, JSON).

## 4. En la web

- **Marca de origen** (icono pequeño de Bluetooth) en tarjetas, tabla e historial. Al pasar el ratón o tocar, el nombre del aparato.
- **Informe para el médico:** una nota al pie si incluye mediciones tomadas con aparato.
- **Gráficas:** sin cambios de momento. Con muchas mediciones automáticas (MEJORAS-11) se valorará distinguirlas.
- Filtro opcional en Registros: «Solo manuales» o «Solo con aparato». Se puede dejar para cuando haya base.
- Textos en `es.json` y `ca.json`.

## 5. Cómo se leen los aparatos

Los aparatos con Bluetooth **estándar** envían los datos en un formato conocido. La lectura de cada formato va en un módulo aparte (`lib/bluetooth/`), sin pantalla, con tests a partir de datos de ejemplo:

| Aparato | Servicio estándar | Dato |
|---|---|---|
| Banda o pulsómetro | Heart Rate (`0x180D`) | Heart Rate Measurement (`0x2A37`) |
| Tensiómetro | Blood Pressure (`0x1810`) | Blood Pressure Measurement (`0x2A35`) |
| Báscula | Weight Scale (`0x181D`) | Weight Measurement (`0x2A9D`) |
| Pulsioxímetro | Pulse Oximeter (`0x1822`) | PLX Spot-Check (`0x2A5E`) |

- Los mismos datos de ejemplo servirán para probar el programa de la base (en Python, MEJORAS-11), para que los dos lean igual.
- Los aparatos que usan un formato **propio** del fabricante no se admiten. Al elegir tensiómetro, hay que comprobar que use el estándar.

## 6. Pruebas

- **Lectura de los formatos:** tests unitarios con datos de ejemplo (con y sin contacto, pulso de 8 y 16 bits, tensión en mmHg y kPa).
- **Ventana de medir:** tests con un aparato simulado (Web Bluetooth falso), incluida la cancelación y la banda sin contacto.
- **API:** `source` y `sourceName` validados; `device` rechazado con sesión de cuenta; al editar un valor, vuelve a `manual`.
- **De extremo a extremo:** el formulario con un aparato simulado. La prueba real, con tu banda y tu móvil.

## 7. Privacidad

- Los datos van del aparato a la app y de la app a nuestra API, como si los escribieras a mano. No pasan por ninguna app ni nube del fabricante.
- Se guarda el nombre del aparato, no su identificador Bluetooth.
- Actualizar PRIVACIDAD.md: qué se guarda del aparato.

## 8. Fases

1. **API**: `source` y `sourceName`, con sus tests, copias de seguridad y exportaciones. Migración.
2. **Web, banda**: lectura de pulso (`lib/bluetooth/`), botón «Medir con Bluetooth» y ventana con el pulso en directo. Prueba real con tu móvil y tu banda en un perfil de prueba.
3. **Web, marca de origen**: icono en tarjetas, tabla e historial; nota en el informe.
4. **Tensiómetro**: elegir un modelo con Bluetooth estándar, añadir su lectura y rellenar tensión y pulso. Lo mismo para báscula y pulsioxímetro si se añaden.

Después, MEJORAS-11 (la base) reutiliza `source`, los formatos y sus datos de ejemplo.

## 9. Decisiones

1. **Duración de la medición del pulso**: 30 segundos (decidido).
2. **Guardar**: la app rellena el formulario y tú guardas (decidido).
3. **Perfil de prueba**: sí, uno aparte («Prueba banda») (decidido).
4. **Tensiómetro** (pendiente): cuando llegue la fase 4, buscar modelos con Bluetooth estándar (por ejemplo, algunos de Omron, A&D o Beurer). Habrá que confirmarlo antes de comprar.
