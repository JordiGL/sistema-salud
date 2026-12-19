# Mejoras — vigésimo quinta revisión: más medidas, de serie y propias

> **Reemplaza a MEJORAS-23.** Aquella solo proponía medidas que crea el usuario, sin avisos ni Bluetooth. Esta junta las dos cosas: medidas de serie para todo lo que tiene un estándar Bluetooth y medidas propias para el resto.

Objetivo: que Vitalai pueda guardar más datos que las cinco medidas de ahora sin depender de que las programemos una a una. Y que, donde se pueda, también se lean con aparatos y avisen.

**Punto de partida (18 dic 2026):**
- Hay cinco medidas fijas: tensión, pulso, oxígeno, CA-125 y peso. Cada una es una columna de `health_metrics` y aparece escrita a mano en unos 30 archivos: formulario, historial, gráficas, menú, umbrales, informe, exportación, cola sin conexión, avisos, traducciones…
- Los tipos de evento y las opciones de contexto y de lugar son listas fijas en el código (`EVENT_TYPES`, `CONTEXT_KEYS`, `LOCATION_KEYS`). En la base de datos ya son texto libre.
- La banda, el tensiómetro, el pulsioxímetro y la báscula se leen por Bluetooth (MEJORAS-22), en la web y en la base.

**La idea, una opción mixta:**
- **Medidas de serie:** las que tienen un estándar Bluetooth las añadimos nosotros, con su lectura, sus avisos y su gráfica. Cada perfil activa las que quiera, como ahora.
- **Medidas propias:** lo que no tiene estándar (colesterol, frecuencia respiratoria, dolor del 0 al 10…) lo crea el usuario. Tienen avisos por rango, pero no Bluetooth.
- **Tipos de evento, contexto y lugar propios:** el usuario añade los suyos a las listas de siempre.

---

## 1. Catálogo Bluetooth

Servicios estándar del Bluetooth SIG (Assigned Numbers). Solo los de salud.

### Ya los usamos

| Servicio | Código | Qué guardamos | Qué más da |
|---|---|---|---|
| Pulso | `0x180D` | Pulso | Intervalos entre latidos (variabilidad del pulso) |
| Tensión | `0x1810` | Alta y baja, pulso | Presión media |
| Pulsioxímetro | `0x1822` | Oxígeno, pulso | — |
| Báscula | `0x181D` | Peso | IMC y altura, si la báscula los da |

### Nuevos

| Servicio | Código | Medidas de serie nuevas | Notas |
|---|---|---|---|
| **Glucosa** | `0x1808` | **Glucosa** (mg/dL), **HbA1c** (%) | Glucómetros de pinchazo. La característica de contexto (`0x2A34`) dice si fue antes o después de comer, con ejercicio o con medicación, y puede traer la HbA1c. Va a nuestro «Contexto». Guarda lecturas en memoria: se piden las nuevas, como el tensiómetro |
| **Glucosa continua** | `0x181F` | La misma **Glucosa** | Sensores continuos: una lectura cada pocos minutos, como la banda. En la base se vigila igual que el pulso (historial cada X minutos y aviso si se sale del rango un rato) |
| **Termómetro** | `0x1809` | **Temperatura** (°C) | Dice dónde se tomó (axila, oído, boca, frente…). Va a nuestro «Lugar» |
| **Composición corporal** | `0x181B` | **Grasa corporal** (%), **Masa muscular** (kg), **Agua corporal** (kg), **Metabolismo basal** (kcal) | Básculas de bioimpedancia. Todo opcional: cada báscula da lo que da. Suele llegar junto con el peso (`0x181D`) |

### De apoyo (no son medidas)

| Servicio | Código | Para qué |
|---|---|---|
| Batería | `0x180F` | Ya lo usamos |
| Datos de usuario | `0x181C` | Básculas y glucómetros de varias personas: de quién es cada medición |
| Hora actual | `0x1805` | Poner el aparato en hora: las mediciones guardadas llevan su hora |
| Información del aparato | `0x180A` | Marca y modelo, para el nombre en Bases |

### Más adelante o descartados

- **Actividad física** (`0x183E`): pasos, distancia, calorías y sueño. Pocos aparatos lo usan; los relojes y pulseras usan formatos propios. **Más adelante.**
- **Sensor de salud genérico** (`0x1840`): estándar reciente que puede llevar casi cualquier medición. Hay muy pocos aparatos y el código hay que confirmarlo en el documento oficial. **A vigilar.**
- **Bombas de insulina** (`0x183A`): controlan un dispositivo médico. **Descartado.**
- **Ciclismo, carrera y máquinas de gimnasio**: no son de salud. **Descartados.**

### A tener en cuenta

- **Que un aparato siga el estándar depende de la marca.** Muchos tensiómetros Omron sí; muchas básculas y glucómetros baratos usan formatos propios. Cada fase de Bluetooth empieza probando un aparato real, como se hizo con la banda.
- **Los bytes exactos** (unidades, banderas, qué bit lleva la HbA1c) se sacan de la especificación oficial de cada servicio al programarlo. Las fuentes de terceros no siempre coinciden.
- **Unidades:** se guarda siempre en una unidad (glucosa en mg/dL, temperatura en °C, masas en kg). Si el aparato envía otra (mmol/L, °F, lb), se convierte al leer.

## 2. Medidas de serie nuevas

| Medida | Unidad | Decimales | Aviso / alerta por defecto | Lectura |
|---|---|---|---|---|
| Glucosa | mg/dL | 0 | Aviso < 70 o > 180 · alerta < 54 o > 250 | `0x1808`, `0x181F` |
| HbA1c | % | 1 | Aviso ≥ 5,7 · alerta ≥ 6,5 | `0x1808` (contexto) |
| Temperatura | °C | 1 | Aviso ≥ 37,5 o < 35,5 · alerta ≥ 38,5 o < 35 | `0x1809` |
| Grasa corporal | % | 1 | Sin avisos | `0x181B` |
| Masa muscular | kg | 1 | Sin avisos | `0x181B` |
| Agua corporal | kg | 1 | Sin avisos | `0x181B` |
| Metabolismo basal | kcal | 0 | Sin avisos | `0x181B` |

- **Los umbrales por defecto son orientativos.** Se cambian en Ajustes → Umbrales, como los de ahora, y la pantalla lo recuerda: los fija cada uno con su médico.
- **Vienen desactivadas** en los perfiles que ya existen: nadie ve campos nuevos sin pedirlos. En Ajustes → Medidas se activan.
- **Avisos:** los mismos de ahora (al móvil, según «Avisos de cada perfil»), con el nombre y la unidad de la medida.

## 3. Medidas propias

Para lo que no tiene estándar. Las crea el propietario o un editor del perfil en Ajustes → Medidas:

| Campo | Ejemplo | Para qué |
|---|---|---|
| Nombre | Colesterol | Menú, formulario, historial |
| Unidad | mg/dL | Detrás de cada valor y en la gráfica |
| Decimales | 0 | Cómo se escribe y se muestra |
| Mínimo y máximo posibles | 50 – 500 | Rechaza errores de tecleo |
| Rango de aviso y de alerta (opcional) | < 200 · < 240 | Colores y avisos al móvil, como las de serie |

- **Solo números.** «Sí/no» («Se ha tomado la medicación») sería el siguiente tipo, si se echa en falta.
- **Sugerencias:** al crear una se pueden elegir de una lista (colesterol total, HDL, LDL, triglicéridos, frecuencia respiratoria, dolor del 0 al 10…) con la unidad y los rangos puestos.
- **El nombre no se traduce:** se ve tal como se escribió. Las sugerencias sí salen en el idioma de cada uno.
- **Límite:** 20 por perfil.
- **Sin Bluetooth.** Si un día una medida propia pasa a tener estándar, se convierte en una de serie (con migración de sus valores).

## 4. Tipos de evento, contexto y lugar propios

- En Ajustes, junto a las de serie, se añaden **tipos de evento** (con nombre y color), **contextos** y **lugares**.
- Las de serie siguen traduciéndose; las propias se ven como se escribieron.
- Se guardan en el JSON de ajustes del perfil (clave `custom_options`, sin migración) (lista, nombre, color, archivada). El registro lleva su identificador en el mismo campo de texto de ahora (`custom:<id>`): **sin cambiar columnas**.
- La API valida contra «las de serie + las del perfil», en vez de solo contra las listas fijas.

## 5. Cómo se construye: un motor de medidas

Para no repetir lo de las cinco de ahora en 30 archivos, cada medida nueva pasa por un solo camino genérico.

- **Catálogo de medidas de serie en el código**, compartido por la API, la web y la base (con un test que comprueba que coinciden, como `shared-with-api.test.ts`): clave, unidad, decimales, límites, umbrales por defecto y de qué servicio Bluetooth se lee.
- **Definiciones de las propias** en una tabla `custom_measures` (perfil, nombre, unidad, decimales, límites, umbrales, orden, archivada).
- **Valores**, de las de serie nuevas y de las propias, en una columna JSON nueva de `health_metrics`, `values`: `{ "glucose": 104, "custom:<id>": 210 }`. Cada registro sigue siendo una fila; la copia de seguridad, la restauración y la cola sin conexión ya mueven el registro entero.
- **Lo genérico, una vez:** campo del formulario, columna y filtro del historial, gráfica de línea, entrada del menú (solo con datos), colores y avisos por umbral, informe y exportación.
- **Las cinco de ahora se quedan en sus columnas** por ahora (fase 8).
- **La base** recibe en su configuración el catálogo y los umbrales de las medidas activadas, y lee los servicios nuevos con sus propios lectores en `health.py`.

## 6. Pantallas: «Nuevo registro» y «Registros»

Con doce medidas o más, el formulario plegable de arriba de «Registros» y la tabla con una columna por medida dejan de caber. Se separan.

### Nuevo registro (pantalla propia)

Sustituye al formulario de «Registros».

- **Cómo se abre:** botón «+ Nuevo registro», fijo abajo a la derecha en el móvil y en el menú en el ordenador. También desde el acceso directo de la app instalada (`?nuevo=1`, que ya existe) y con su propia dirección (`?seccion=nuevo`), para que «atrás» funcione como en el resto.
- **Primero, qué se apunta:** fichas con las medidas activas del perfil (de serie y propias) y una para **Evento**. Se pueden marcar varias: un registro es un momento, como ahora (tensión y pulso juntos).
- **Solo salen los campos de lo elegido.** Las que se pueden leer con Bluetooth llevan su botón «Leer con el aparato», que rellena el campo como hoy hace la banda.
- **Lo común, debajo:** fecha y hora (por defecto ahora, cambiable para apuntar algo de antes), contexto, lugar y notas. Contexto y lugar solo si alguna medida elegida los usa.
- **Recuerda lo de la última vez** en ese dispositivo: si siempre se apuntan tensión y pulso, salen ya marcadas.
- **Al guardar**, vuelve a «Registros» con lo nuevo resaltado, como ahora. Sin conexión, va a la cola como siempre.
- **Solo propietarios y editores** ven el botón, como el formulario de ahora.

### Registros (rehecha)

- **Una lista por días**, en vez de la tabla. Cada registro muestra solo lo que tiene: «08:30 · Tensión 120/80 · Pulso 72 · En casa». Los eventos van en la misma lista, con su color.
- **Fuera de rango**, marcado como ahora: color, icono y el texto «Aviso» o «Alerta» para lectores de pantalla.
- **Filtros arriba:** por medida (fichas), por fechas, «solo fuera de rango» y con o sin eventos.
- **Vista de tabla en el ordenador**, eligiendo qué columnas se ven. Para comparar valores es más cómoda que la lista. Se recuerda en el dispositivo.
- **Editar y borrar**, desde cada registro, como ahora (MODALES.md). Al editar se usan los mismos campos de «Nuevo registro».
- **Exportar** no cambia: PDF y CSV con todas las medidas que tengan valores.
- **En cada gráfica**, la tabla de debajo pasa a ser esta misma lista, filtrada por su medida.
- **Accesibilidad:** el escaneo de axe-core de MEJORAS-24 cubre las dos pantallas nuevas desde el primer día.

## 7. Fases

Cada fase se puede usar sola.

**Estado:** fases 1 a 4 hechas (sin commit aún). La 2 lleva la migración `20261218100000_metric_values` (columna `values`); las medidas nuevas vienen desactivadas y salen en una sola columna «Otras medidas» del historial hasta la fase 3.

Fase 4 (hecha, sin aparatos reales): glucómetro (`0x1808`/`0x2A18`, con petición de la última lectura por `0x2A52`) y termómetro (`0x1809`/`0x2A1C`) en la web («Leer con el aparato» junto al campo) y en la base (tipos «glucose» y «thermometer», mediciones en `values`). Pendiente: contexto de la glucosa y lugar de la temperatura (hoy no se guardan), HbA1c por `0x2A34`, hora del aparato, y probar con un glucómetro y un termómetro reales.

Fase 3 (hecha): pantalla «Nuevo registro» (`?seccion=nuevo`, fichas de medidas y evento, fecha y hora, recuerda lo último elegido), botón en menú y móvil; «Registros» con cabecera por días en las tarjetas y columnas elegibles en la tabla. Pendiente de la fase 3: lista de «Registros» sin tabla de columnas por medida y «solo fuera de rango/con o sin eventos» como fichas (los filtros de ahora se mantienen).

1. **Tipos de evento, contexto y lugar propios** (punto 4). Lo más sencillo: sin migrar datos ni tocar las medidas.
2. **Motor de medidas y medidas de serie nuevas, a mano:** columna `values`, catálogo, lo genérico de la web y la API, y las siete medidas del punto 2 con sus umbrales y avisos. Ya se pueden apuntar glucosa o temperatura a mano.
3. **Pantallas nuevas** (punto 6): «Nuevo registro» y la lista de «Registros». Se hacen ya con todas las medidas, las de antes y las nuevas.
4. **Bluetooth de glucosa y termómetro** (`0x1808`, `0x1809`), en la web y en la base. Empieza probando un glucómetro y un termómetro reales.
5. **Composición corporal** (`0x181B`, con `0x181C`), junto con la báscula de ahora.
6. **Glucosa continua** (`0x181F`) en la base, vigilada como el pulso.
7. **Medidas propias** (punto 3), sobre el mismo motor.
8. **Más adelante, si compensa: las cinco de ahora al motor.** Pasar sus columnas a `values` (migración de datos y copia antes) para que haya un solo camino. La tensión necesita que una medida pueda tener dos valores (alta y baja).

## 8. Privacidad y documentación

- `PRIVACIDAD.md`: los datos nuevos que se pueden guardar (glucosa, temperatura, composición corporal y lo que cree el usuario) y que las definiciones propias son del perfil.
- `base-app/README.md`: los aparatos nuevos que lee la base.
- La guía de MODALES.md para crear, editar y archivar medidas y opciones.

## 9. Por decidir

1. **¿Pasar las cinco de ahora al motor (fase 8)?** Recomiendo dejarlo para el final: el motor se prueba primero con lo nuevo, sin riesgo para los datos de siempre.
2. **Glucosa en mg/dL o también mmol/L.** Recomiendo solo mg/dL, la unidad habitual en España, convirtiendo lo que llegue en mmol/L.
3. **¿Activar las nuevas en perfiles nuevos?** Recomiendo que no: un perfil nuevo empieza con las cinco de siempre y se activan las demás si hacen falta.
4. **Glucosa continua (fase 6):** los sensores más comunes (FreeStyle Libre, Dexcom) no usan el estándar `0x181F` abiertamente. Antes de hacer la fase, confirmar que hay un sensor que se pueda leer.
5. **¿Mantener la vista de tabla en el ordenador?** Recomiendo que sí, con columnas a elegir.
6. **¿Un registro con varias medidas o una medida por registro?** Recomiendo varias, como ahora: es un momento, y así el contexto y las notas se escriben una vez.

## 10. Fuentes

- Bluetooth SIG, [Assigned Numbers](https://bluetooth.com/wp-content/uploads/Files/Specification/Assigned_Numbers.html) (códigos de servicio).
- Bluetooth SIG, [Glucose Service v1.0.1](https://www.bluetooth.com/wp-content/uploads/Files/Specification/HTML/GLS_v1.0.1/out/en/index-en.html) y [CGMS v1.0.2](https://bluetooth.com/wp-content/uploads/Files/Specification/HTML/CGMS_v1.0.2/out/en/index-en.html).
- [Nordic Bluetooth numbers database](https://github.com/NordicSemiconductor/bluetooth-numbers-database), [Zephyr `bluetooth/uuid.h`](https://docs.zephyrproject.org/latest/doxygen/html/bluetooth_2uuid_8h.html).
- Campos de composición corporal y de contexto de glucosa: [bluetooth-sig-python](https://ronanb96.github.io/bluetooth-sig-python/supported-characteristics), [Espressif BCS](https://docs.espressif.com/projects/esp-iot-solution/en/latest/bluetooth/ble_bcs.html).

Fase 5 (hecha, en la base): composición corporal (`0x2A9C`) junto al peso de la báscula; da grasa %, músculo, agua y metabolismo basal según lo que traiga cada báscula. Sin probar con una báscula real.

Para la fase 7: grupos de medidas (`vitales`, `cuerpo`, `análisis`) y un bloque «Análisis» propio en «Nuevo registro», con su fecha. CA-125 y HbA1c pasarían allí, y las medidas propias elegirían grupo.

Fase 6 (glucosa continua `0x181F`): saltada. Los sensores comunes (FreeStyle Libre, Dexcom) no usan el estándar abierto; se hará cuando haya uno que se pueda leer.

Fase 7 (hecha): tabla `custom_measures` (migración `20261218110000_custom_measures`, también en la copia y la restauración), rutas `settings/custom-measures` (listar, crear, cambiar/archivar), valores en `values` con la clave `custom:<id>`, avisos por sus propios límites (colores y notificaciones). En la web: tarjeta «Medidas propias» en Ajustes → Tipos y medidas, activación en «Medidas» del perfil, ficha en «Nuevo registro», bloque «Análisis» (CA-125, HbA1c y las propias del grupo Análisis), edición, tabla y tarjetas de «Registros». También: gráfica y entrada de menú de cada medida propia (`?seccion=custom:<id>`), informe, exportación CSV/XML y filtro por medida. Las sugerencias (colesterol total, HDL, LDL, triglicéridos, frecuencia respiratoria y dolor) rellenan unidad y rangos orientativos. Documentación del punto 8 al día.

CA-125 es opcional en los perfiles nuevos (nacen sin él); los anteriores lo conservan.
