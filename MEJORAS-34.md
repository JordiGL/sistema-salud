# Mejoras — trigésima cuarta revisión: una gráfica para cada tipo de medida

Objetivo: que cada medida se dibuje con la forma que mejor la explica. Ahora todas usan la misma: una línea con puntos.

**Estado (2 ene 2027):** hecho, fases 1 a 6.

---

## 1. Qué hay ahora y qué falta

Una sola gráfica (`MetricChart`) sirve para todas las medidas: una línea recta entre mediciones y, si no caben los puntos, puntos sueltos con la media de 14 días. Funciona bien para el peso. En las demás se pierde algo:

| Medida | Cómo se registra | Qué no se ve bien ahora |
|---|---|---|
| Tensión | Dos números a la vez, pocas veces al día | Son dos líneas separadas: no se ve qué sistólica va con qué diastólica, ni la distancia entre las dos |
| Pulso y oxígeno, con la base en casa | Uno cada 15 minutos (se puede cambiar): casi 3.000 al mes | Una nube de puntos. No se ve entre qué valores se movió cada día, ni a qué horas sube o baja |
| Glucosa | Varias veces al día, y cambia mucho según la hora | La línea une la de la mañana con la de después de comer: un zigzag que no dice nada |
| Temperatura | Muchas seguidas unos días, y luego nada en meses | La línea cruza los meses vacíos como si se hubiera medido |
| CA-125, HbA1c y análisis | Una cada varias semanas o meses | Cinco puntos en una gráfica de 400 px, sin el valor escrito. Con una sola medición, un punto solo en un cuadro vacío |
| Varios análisis a la vez | Hasta 40 medidas propias, cada una con sus límites | Hay que abrirlas una a una. En el informe completo, una gráfica grande por cada una |

Además, los límites son rayas: hay que mirar a qué lado cae cada punto. Una franja de fondo lo dice de un vistazo.

## 2. Las formas

Cinco, y ninguna más. La línea actual es una de ellas.

| Forma | Para | Qué enseña |
|---|---|---|
| **A. Línea** (la de ahora) | Peso, composición corporal, metabolismo, medidas propias de «cuerpo» | Una tendencia lenta |
| **B. Barras de tensión** | Tensión | Cada medición, entera: de la diastólica a la sistólica |
| **C. Banda del día** | Pulso y oxígeno, cuando hay muchas mediciones | Mínimo, máximo y media de cada día |
| **D. Puntos sobre la franja** | Glucosa, temperatura, medidas propias de «constantes»; también pulso y oxígeno con pocas mediciones | Cuántos valores caen dentro de los límites y cuáles no |
| **E. Análisis** | CA-125, HbA1c, medidas propias de «análisis» | Pocos valores, con su número escrito y su sitio respecto a los límites |

### A. Línea: se queda como está

Con una excepción: **no unir dos mediciones muy separadas**. Si entre ellas hay mucho más tiempo del habitual en esa medida, la línea se corta. Hoy un hueco de seis meses parece una evolución medida.

Las líneas de pérdida de peso no cambian.

### B. Tensión: una barra por medición

```
160 ┤
    │      ◆
140 ┤┄┄┄┄┄┄┃┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄ 139
    │  ●   ┃       ●
120 ┤  ┃   ┃   ●   ┃   ●
    │  ┃   ┃   ┃   ┃   ┃
100 ┤  ┃   ┃   ┃   ┃   ┃
    │┄┄┃┄┄┄○┄┄┄┃┄┄┄┃┄┄┄┃┄┄┄┄┄┄ 89
 80 ┤  ○       ┃   ○   ┃
    │          ○       ○
    └──┴───┴───┴───┴───┴──
      3 mar   5 mar   7 mar
```

- El extremo de arriba es la sistólica (punto lleno) y el de abajo, la diastólica (punto hueco): se distinguen sin depender del color.
- Cada extremo lleva su propio estado, con las formas de ahora: triángulo, aviso; rombo, alerta.
- Con muchas mediciones las barras se pisan. Entonces, como ahora: puntos sueltos y las dos líneas de media. Pasa a partir de 40 mediciones en el móvil y 90 en el ordenador y en el informe.

### C. Pulso y oxígeno: la banda del día

```
110 ┤        ▲
    │       ░░░
 90 ┤  ░░░  ░░░  ░░░       ░░░
    │  ░░░  ░░░  ░░░       ░░░
 70 ┤  ━━━  ━━━  ━━━       ━━━   ← media
    │  ░░░  ░░░  ░░░       ░░░
 50 ┤  ░░░       ░░░       ░░░
    └───┴────┴────┴────┴────┴──
        3    4    5    6    7 mar
                       └ sin mediciones: hueco
```

- La banda va del mínimo al máximo; la raya es la media.
- **Un día con valores en aviso o alerta siempre se ve.** Se marca el más alto y el más bajo del día si están fuera de límites, y al tocarlo se lee cuántos hubo. Marcarlos todos, uno a uno, llena la gráfica de triángulos: de noche es habitual bajar de 60. Las medias semanales se quitaron en MEJORAS-8 porque escondían esos valores: no se repite ese error.
- Un día sin mediciones queda vacío, sin unir.
- Cada tramo depende del periodo: una hora con 7 días (seis horas en el móvil, donde 168 barras no caben), un día con 15 o 30 y, con «Todo», una semana o un mes si los días no caben. La leyenda dice cuál es.
- En el oxígeno, el techo es 100 y lo que se busca es la bajada: el mínimo de cada día lleva su punto.
- Una medición suelta en un día es un punto, no una banda.

**Por horas.** Con esta forma aparece un botón «Evolución · Por horas»:

```
 90 ┤              ░░░░░░
    │         ░░░░░░░░░░░░░░░
 70 ┤     ░░░━━━━━━━━━━━━━━━━░░░
    │ ━━━━━━━░░░          ░░░━━━
 50 ┤ ░░░░░░
    └─┴─────┴─────┴─────┴─────┴
      0     6     12    18    24 h
```

Junta todos los días del periodo en uno solo de 24 horas, en hora de Madrid. Contesta a «¿a qué horas lo tiene más alto?», que hoy no se puede ver. Sirve también para la glucosa, con puntos en vez de banda. Solo sale si hay mediciones a horas variadas (doce o más, en tres de las cuatro partes del día); si no, no hay botón. Por horas no se ven los eventos: no hay fechas donde ponerlos.

### D. Glucosa y temperatura: puntos sobre la franja

```
200 ┤          ▲
    │
180 ┤▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒
    │▒▒●▒▒▒▒▒▒▒▒▒▒●▒▒▒▒▒▒▒▒▒▒▒▒
130 ┤▒▒▒▒▒●▒▒▒▒▒▒▒▒▒▒●▒▒▒▒▒▒●▒▒
    │▒●▒▒▒▒▒●▒▒▒▒●▒▒▒▒▒▒●▒▒▒▒▒▒
 70 ┤▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒
    └──────────────────────────
```

- Sin línea entre puntos en la glucosa. En la temperatura, solo entre mediciones seguidas, para seguir un episodio de fiebre.
- La franja gris es lo que queda **dentro de los límites de aviso del perfil**. La alerta sigue siendo una raya con su número.
- Se llama «Dentro de tus límites», nunca «normal»: los límites los pone cada uno.
- Sin límites configurados no hay franja.

### E. Análisis: pocos valores, bien escritos

Con dos mediciones o más:

```
 60 ┤  ▲ 58
    │   ╲
 40 ┤    ╲━━━▲ 41
 35 ┤▒▒▒▒▒▒▒▒▒╲▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒
    │▒▒▒▒▒▒▒▒▒▒╲▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒
 20 ┤▒▒▒▒▒▒▒▒▒▒▒╲━━● 22━━━● 19▒
  0 ┤▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒
    └──┴───────┴─────┴─────┴──
      sep     nov   ene   mar
```

- El valor, escrito junto al punto mientras quepa. No hace falta tocar.
- Sin media en ninguna: con cuatro valores en un año no dice nada (ya es así en CA-125).

Con una sola medición no se dibuja una gráfica, sino dónde cae el valor:

```
  Ferritina        48 ng/ml
  ├────┤▒▒▒▒●▒▒▒▒▒▒▒▒▒▒▒▒├────┤
       30               300
```

## 3. Muchos análisis a la vez

En el informe completo, 20 análisis son 20 gráficas grandes. Propuesta: una **tabla con minigráfica**, una fila por medida.

| Medida | Último | Cambio | Evolución | Dentro de límites |
|---|---|---|---|---|
| Hemoglobina | 11,8 g/dl | +0,6 | `╱╲╱` | `├─●▒▒▒▒▒─┤` |
| Ferritina | 48 ng/ml | −12 | `╲_╱` | `├──▒●▒▒▒▒─┤` |

- Cada minigráfica usa su propia escala: sirve para ver la forma, no para comparar una medida con otra.
- El cambio no lleva color: subir no es bueno ni malo por sí mismo (como en MEJORAS-8).
- La gráfica grande queda para las medidas que no son análisis, y para el CA-125.

En la app no se añade ninguna pantalla. Si en el informe resulta útil, se valora ponerla también en Registros.

## 4. Cómo se elige la forma

**Sola.** Ni ajustes ni menú de tipos de gráfica. Depende de dos cosas:

1. **La medida**, según la tabla del punto 2. Las propias usan su grupo (constantes, cuerpo o análisis), que ya se pide al crearlas.
2. **Cuántas mediciones se ven.** El pulso apuntado a mano una vez al día sale con puntos (D); con la base en casa, con la banda (C). El paso es el que ya existe para «no caben los puntos»: más de 40 en el móvil o 200 en el ordenador.

El único botón nuevo es «Evolución · Por horas».

## 5. Lo que no cambia

- Periodos, momento del día, contexto, tipos de evento y la franja de eventos de arriba.
- Triángulo y rombo para aviso y alerta, con el mismo criterio que la tabla.
- Gráficas en grises: el color se reserva para los estados y los eventos.
- La barra de datos del móvil y el cuadro del ordenador. En una banda dicen el día, el mínimo, el máximo, la media y cuántas mediciones hay.
- El resumen (último, mínimo, máximo, media) y la lista de valores de debajo.
- No se interpreta nada: se enseñan los datos y los límites del perfil.

## 6. Por dentro

Solo la web. Sin cambios en la API ni en la base de datos.

- **`form` en `MetricChartConfig`:** `line`, `pressure`, `points` o `lab`. La banda no se configura: es lo que pasa con `points` en pulso y oxígeno cuando no caben.
- **Una capa por forma**, dibujada dentro de la gráfica actual con sus mismas escalas, como ya hace `DenseDots`. Así el cuadro, el teclado, los eventos y los filtros siguen funcionando sin rehacerlos.
- **Cálculos aparte y con tests** (`lib/chart-buckets.ts`): agrupar por hora, día o semana, y por hora del día. En hora de Madrid, también con el cambio de hora.
- **El informe usa las mismas capas.** Ahora `ReportChart` repite los cálculos de límites y estados de `useChartData`. Se sacan a un sitio común antes de añadir formas; si no, habría que hacerlo todo dos veces.
- **Rendimiento:** la banda dibuja menos que ahora (30 tramos en vez de miles de puntos). Se mantiene el objetivo de MEJORAS-9: abrir en menos de 0,5 s en el móvil.

**A tener en cuenta:** la app carga solo los últimos 90 días de la base en casa. Hasta tocar «Cargar todo», la banda no enseña lo anterior, y tiene que decirlo igual que Registros.

## 7. Accesibilidad e impresión

- Nada depende solo del color: lleno y hueco en la tensión, formas en los estados, números en los límites.
- La franja de límites tiene que verse en claro, en oscuro y en papel en blanco y negro, sin tapar los puntos.
- El nombre de la gráfica para el lector de pantalla dice también la forma: «Gráfica: Pulso, mínimo, máximo y media de cada día».
- Los valores siguen estando en texto, en la lista de debajo.

## 8. Fases

Cada una se puede publicar sola.

| Fase | Qué | Tests |
|---|---|---|
| 0 ✅ | Maqueta de las cinco formas, en móvil y ordenador, claro y oscuro. **Se decide aquí** | — |
| 1 ✅ | Cálculos comunes entre la app y el informe. No cambia nada a la vista | Los de ahora, más los de límites y estados |
| 2 ✅ | Franja de límites y puntos sin unir (D), y cortes de la línea en los huecos (A) | Con y sin límites, con un solo límite, huecos |
| 3 ✅ | Barras de tensión (B) | Estados en cada extremo, muchas mediciones, un dato mal escrito |
| 4 ✅ | Banda del día y «Por horas» (C) | Cambio de hora, días vacíos, un solo valor, avisos siempre visibles |
| 5 ✅ | Análisis (E): valores escritos y medición única | Una, dos y muchas mediciones; valor 0 |
| 6 ✅ | Tabla con minigráficas en el informe | Impresión con 1, 20 y 40 medidas |

En las fases 2 a 5, el informe cambia a la vez que la app, y se pasan las pruebas de accesibilidad.

**Por dónde empezar:** la 4 es la que más se nota para quien tiene la base en casa, y la 3 para quien se toma la tensión a mano. La 1 y la 2 son cortas y van antes porque las demás se apoyan en ellas.

## 9. Decidido con la maqueta

1. **Huecos en la línea:** cortada. Hay hueco cuando pasa más de un mes y, además, más de cuatro veces el tiempo habitual entre mediciones.
2. **«Por horas»:** botón a la vista. En el móvil, en una fila propia debajo del periodo.
3. **Tensión repetida** (dos o tres tomas en cinco minutos): barras un poco separadas, para que se vean todas.

## 10. Fuera de este plan

- **Dos medidas en la misma gráfica con dos escalas** (pulso y oxígeno, por ejemplo): según cómo se ajuste cada escala, parece que van juntas aunque no sea así.
- **Barras apiladas con la composición corporal:** el músculo contiene agua. Sumar grasa, músculo y agua contaría una parte dos veces.
- **Gráficas circulares y marcadores tipo velocímetro:** ocupan mucho y dicen un solo número.
- **Elegir el tipo de gráfica a mano.**
- **Predicciones** o líneas que sigan más allá del último dato.
