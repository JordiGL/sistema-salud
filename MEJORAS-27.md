# Mejoras — vigésimo séptima revisión: una columna por medida en «Registros»

Objetivo: que glucosa, HbA1c, temperatura, composición corporal y las medidas propias tengan su columna en la tabla de «Registros», igual que tensión, pulso u oxígeno.

**Estado:** diseño elegido (19 dic 2026). Las 6 fases hechas.

**Cambios pedidos al probarlo** (mandan sobre lo que dice más abajo):
- La nota no tiene columna: su botón va con los de editar y eliminar, en una última columna sin título.
- «Fecha», «Contexto» y esa última columna ocupan las dos filas de la cabecera, con el nombre abajo.
- «Fecha» y «Contexto» van al ancho de su contenido.
- En el ordenador, la barra para desplazarse de lado se queda pegada abajo de la pantalla.
- En el móvil, los grupos van dentro de la tabla, igual que en el ordenador: la opción A de [Registros en el móvil](https://claude.ai/artifact/3yzStESt22qQocrLJccAP4). La fila de botones de encima repetía los nombres. Al desplazar la tabla, el nombre del grupo y el tipo de evento se quedan junto a la fecha.

**Diseño:** grupos sobre la cabecera, la opción A de [Registros: columnas por grupos](https://claude.ai/artifact/23bc4mXvQCbuPVw1dQcGk8). Se descartaron las pestañas de una en una (no dejan comparar grupos) y llevarlo todo al desplegable (los grupos no se ven).

**Punto de partida (19 dic 2026):**
- Esas medidas van **todas juntas** en la columna «Otras medidas», una debajo de otra. Un registro con nueve medidas hace una fila altísima.
- No se pueden comparar de un día a otro: hay que buscar cada valor dentro de su celda.
- No se puede ordenar por ellas, y en «Columnas» se ocultan todas o ninguna.
- En la pantalla de una medida (por ejemplo, Glucosa), la tabla de debajo de la gráfica enseña también las demás.
- La exportación a CSV y XML **ya** saca una columna por medida: no cambia.

**Solo cambia la pantalla.** Los datos siguen guardados igual (`values`): no hay migración ni cambios en la API. Las tarjetas tampoco cambian.

---

## 1. Qué columnas salen

Una medida tiene columna si se cumplen las tres cosas:

1. **El perfil la lleva activada** (o, si es propia, no está archivada). Es la regla que ya siguen las cinco de siempre.
2. **Hay algún valor apuntado.** Una columna vacía solo quita sitio. Se mira en todos los registros cargados, no en los filtrados, para que no aparezcan y desaparezcan columnas al buscar.
3. **No se ha ocultado** en «Columnas».

Si su grupo está plegado, la columna no se ve, pero cuenta en el resumen del grupo (punto 3).

La columna «Otras medidas» desaparece.

**Un cambio a tener en cuenta:** hoy «Otras medidas» enseña también valores de medidas desactivadas o archivadas. Dejarán de verse en la tabla. No se borran: siguen en las tarjetas y en la exportación.

## 2. Orden

Por grupos, los mismos de «Nuevo registro», con una línea vertical al empezar cada uno:

| Grupo | Columnas |
|---|---|
| — | Fecha |
| Constantes | Tensión, Pulso, Oxígeno, Glucosa, Temperatura y las propias de este grupo |
| Análisis | CA-125, HbA1c y las propias de este grupo |
| Composición | Peso, Lugar, Grasa corporal, Masa muscular, Agua corporal, Metabolismo basal y las propias de este grupo |
| — | Contexto, Nota, Acciones |

Solo se mueven dos de las de ahora: CA-125 pasa a Análisis y Contexto pasa al final, junto a la Nota.

Fecha, Contexto, Nota y Acciones no son de ningún grupo: no se pliegan.

## 3. Los grupos sobre la cabecera

Encima de los nombres de las columnas hay una fila con un botón por grupo: **Constantes**, **Análisis** y **Composición**.

- **Al pulsar un grupo**, sus columnas se despliegan hacia la derecha. Al volver a pulsar, se pliegan.
- **Puede haber varios abiertos** a la vez, para comparar.
- **La primera vez solo está abierto Constantes.** Si el perfil no tiene datos de Constantes, se abre el primer grupo que tenga.
- **Se recuerda** qué grupos están abiertos, en el dispositivo, igual que las columnas ocultas.
- **Un grupo sin columnas** no sale.

**Plegado no desaparece.** Queda una columna estrecha que resume cada fila:

| En el registro | Se lee |
|---|---|
| Alguna medida en alerta | «4 fuera», en rojo y con el icono de alerta |
| Alguna en aviso, ninguna en alerta | «1 fuera», en ámbar y con el icono de aviso |
| Todo en orden | «3 datos», en gris |
| Nada apuntado | «–» |

«Fuera» suma avisos y alertas. El resumen cuenta solo las columnas no ocultas, para que al abrir el grupo se vea lo mismo que decía. De las ocultas avisa el borde de la fila (punto 5). Peso y Lugar cuentan como una medida.

**En el ordenador**, el botón ocupa el ancho de las columnas de su grupo, con la flecha junto al nombre. Debajo, el grupo plegado pone «4 medidas · plegado».

**En el móvil**, igual. Para que no se pierda al mover la tabla de lado, el nombre del grupo abierto se queda junto a la fecha mientras se ven sus columnas.

**Accesibilidad:** son botones de verdad, con `aria-expanded`, de 44 px de alto. Aviso y alerta se distinguen también por el icono, no solo por el color.

Si se despliegan con animación, seguir [ANIMACIONES.md](ANIMACIONES.md).

## 4. Que quepa

Con todos los grupos abiertos pueden ser más de 15 columnas. Medidas para que se pueda leer:

- **La fecha se queda fija** a la izquierda al desplazar la tabla de lado. Sin eso, a la derecha no se sabe de qué día es cada valor.
- **La unidad va en la cabecera**, pequeña y debajo del nombre, no en cada celda.
- **Columnas estrechas**, del ancho de su contenido. Los nombres largos («Metabolismo basal») se parten en dos líneas.
- **Filas de una altura:** un valor por celda.

La fecha fija necesita fondo propio en cada tipo de fila (normal, evento, al pasar el ratón) para que no se transparente lo que pasa por debajo.

## 5. Lo que gana cada columna

- **Se ordena** pulsando su cabecera, como las demás, con los vacíos al final. Si se pliega el grupo por el que está ordenada, la tabla vuelve a ordenarse por fecha: si no, no se sabría por qué está en ese orden.
- **Se oculta por separado** en «Columnas».
- **Colores de aviso y alerta**, como ahora.
- **Marca de origen** si la midió un aparato, donde ya salga.

**Los avisos no se pueden perder:** hoy el color del borde de la fila cuenta solo las columnas visibles. Con más columnas es más fácil ocultar una que está en alerta. El borde pasará a contar **todas las medidas del registro**, también las ocultas y las de grupos plegados.

## 6. El botón «Columnas»

Los grupos son para el día a día. Este botón es para quitar medidas sueltas que no interesan, como Metabolismo basal. Ocultar una medida aquí no abre ni pliega su grupo.

- Las medidas se agrupan como en el punto 2, con su título. Solo aparecen las que cumplen 1 y 2 del primer punto.
- Con muchas medidas, el desplegable del ordenador tendrá altura máxima y se desplazará por dentro. El botón «Mostrar todas» queda siempre a la vista. En el móvil la hoja ya funciona así, salvo el botón, que también se fijará abajo.
- **Lo que ya se había elegido se respeta:** quien tuviera oculta «Otras medidas» empezará con todas ellas ocultas, y podrá mostrar una a una.

Seguir [MODALES.md](MODALES.md), [BOTONES.md](BOTONES.md) y [SELECTORES.md](SELECTORES.md).

## 7. La tabla de debajo de cada gráfica

La pantalla de Glucosa enseñará fecha, contexto, **glucosa** y nota. Lo mismo en las demás medidas nuevas y en las propias, como ya hacen Pulso o Peso. Son pocas columnas: aquí no hay grupos.

## 8. Los eventos

Hoy el tipo de evento («Analítica», «Quimioterapia»…) va dentro de la columna de Tensión. Si se oculta Tensión, o el perfil no la lleva, **la fila no dice qué evento es**.

Arreglo: el tipo ocupa el ancho de todas las columnas de medidas, también las de los grupos plegados, en lugar de una celda de Tensión y el resto vacías.

## 9. Cómo se hace

Hoy las columnas están escritas a mano en cuatro sitios que tienen que coincidir: cabecera, fila de medición, fila de evento y botón «Columnas». Con columnas que dependen del perfil eso ya no vale.

**Una sola lista de columnas** (`lib/history-columns.ts`): clave, nombre, unidad, grupo, cómo se saca el valor y por qué se ordena. Los cuatro sitios la leen. Las medidas nuevas y las propias entran solas.

| Archivo | Cambio |
|---|---|
| `lib/history-columns.ts` (nuevo) | La lista, qué columnas salen y en qué orden. Sin React, con sus tests |
| `table/HistoryTableHeader.tsx` | Dibuja la lista: nombre, unidad, orden. Encima, la fila de grupos |
| `table/GroupToggles.tsx` (nuevo) | Los botones de grupo |
| `lib/open-groups.ts` (nuevo) | Qué grupos están abiertos, guardado en el dispositivo |
| `table/MetricRow.tsx` | Una celda por columna, o el resumen si el grupo está plegado; el borde cuenta todas las medidas |
| `table/EventRow.tsx` | El tipo ocupa todas las columnas de medidas |
| `HistoryTableView.tsx` | Ordena con la lista; calcula las visibles y los grupos abiertos |
| `ColumnChooser.tsx` | Grupos a partir de la lista; altura máxima |
| `lib/hidden-columns.ts` | Pasa «Otras medidas» oculta a sus columnas |
| `charts/chart-configs.tsx` | La tabla de cada medida pide su propia columna |

## 10. Orden

1. **Lista única de columnas**, con las de ahora y sin que cambie nada a la vista. Los tests que hay tienen que seguir pasando.
2. **Una columna por medida**, con su orden, su unidad y el borde de la fila. Se quita «Otras medidas».
3. **Grupos sobre la cabecera:** abrir y plegar, resumen del grupo plegado y nombre pegado a la fecha al desplazar.
4. **Fecha fija y anchos.** Mirarlo a 360 px y en ancho de ordenador, en claro y en oscuro.
5. **Botón «Columnas»** por grupos y lo ya elegido.
6. **Tablas de las gráficas y fila de eventos.**

Se prueba con «Rosa Ejemplo», de la base ficticia, que lleva todas las medidas.

**Se da por hecho cuando:**
- Cada medida con datos tiene su columna, se ordena y se oculta sola.
- Los grupos se abren y se pliegan, varios a la vez, y al volver a entrar siguen como se dejaron.
- Un grupo plegado dice cuántas medidas tiene fuera de rango en cada fila.
- En el móvil, al desplazar la tabla se sigue viendo el nombre del grupo y se puede plegar.
- Una fila con nueve medidas mide lo mismo que las demás.
- Al desplazar la tabla se sigue viendo la fecha.
- Un registro con una alerta en una columna oculta o en un grupo plegado sigue teniendo el borde rojo.

## 11. Decidido

1. **Qué se ve la primera vez:** Constantes abierto, los demás grupos plegados con su resumen.

Por defecto, si no se dice otra cosa:

2. **Las columnas y los grupos se recuerdan por dispositivo**, no por perfil: cada perfil ya enseña solo sus medidas.
3. **No se puede cambiar el orden arrastrando:** es el mismo que al apuntar.
