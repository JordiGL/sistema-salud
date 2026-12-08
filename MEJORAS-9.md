# Mejoras — novena revisión: rendimiento

Revisión de la velocidad de la web en ordenador y en móvil. Base: el código actual, la compilación de producción y mediciones en local con la API simulada, con dos tamaños de datos:

- **6 meses** (121 registros), parecido a lo que hay ahora.
- **3 años** (3.286 registros, tres al día), para ver qué pasará cuando crezca.

El «móvil» se ha simulado con 390 px de ancho y el procesador 4 veces más lento, que es lo habitual en un móvil de gama media. Las mediciones no incluyen la red real ni el arranque en frío de Vercel: eso se mide en producción (punto 0).

En resumen: **en ordenador va bien; en móvil, cambiar de gráfica ya tarda alrededor de un segundo y, con los años, llegará a cinco.** Además, cada vez que se abre la app se esperan 2 segundos fijos por la pantalla inicial.

---

## Mediciones de partida

| | Ordenador, 6 meses | Móvil, 6 meses | Ordenador, 3 años | Móvil, 3 años |
|---|---|---|---|---|
| Abrir Tensión | 0,25 s | **1,3 s** | 0,7 s | **4,9 s** |
| Abrir Pulso | 0,15 s | 0,8 s | 0,75 s | **4,2 s** |
| Abrir Peso | 0,13 s | 0,65 s | 0,5 s | 1,4 s |
| Volver a Registros | 0,15 s | 0,9 s | 0,2 s | 0,9 s |
| Tiempo con la pantalla bloqueada (en esos cambios) | 0,3 s | 4,2 s | 1,5 s | **16 s** |
| Datos de registros (JSON) | 17 KB | 17 KB | 458 KB | 458 KB |
| Página inicial (HTML) | 333 KB | 333 KB | 837 KB | 837 KB |

**Después de los cambios** (mismas pruebas; las gráficas, con el código ya descargado en segundo plano):

| | Ordenador, 6 meses | Móvil, 6 meses | Ordenador, 3 años | Móvil, 3 años |
|---|---|---|---|---|
| Abrir Tensión (primera gráfica) | 0,47 s | 1,3 s | 0,57 s | 2,1 s |
| Abrir Pulso | 0,15 s | 0,7 s | 0,2 s | **1,0 s** (antes 4,2) |
| Abrir Peso | 0,15 s | 0,6 s | 0,2 s | 1,1 s |
| Volver a Registros | 0,1 s | **0,5 s** (antes 0,9) | 0,1 s | 0,6 s |
| JavaScript al abrir la app | 963 KB (antes ~1,45 MB); otros 490 KB se descargan luego, en segundo plano | | | |

La primera gráfica que se abre tarda más porque el navegador prepara su código la primera vez. En Tensión con 3 años pesa también que los datos de prueba tienen miles de valores fuera de límites, muchos más que los reales.

Otros datos:
- **JavaScript:** 1,5 MB (465 KB comprimido). Un solo fichero de 845 KB (251 KB comprimido) lleva las gráficas, Ajustes y el formulario, y se descarga aunque solo se mire Registros.
- **Pantalla inicial:** se muestra 2 s fijos más medio segundo de transición en cada sesión nueva; en la app instalada, cada vez que se abre.

---

## 0. Medir en producción primero

Lo de arriba es en local. Falta saber cuánto tarda de verdad la primera carga (el arranque en frío de la API en Vercel, la base de datos y la red del móvil).

Propuesta: medir unas cuantas aperturas reales (en frío y en caliente) desde el móvil y el ordenador, apuntar los tiempos aquí y repetir al acabar cada bloque. Opcional: activar Speed Insights de Vercel, que mide a los usuarios reales sin servicios de terceros.

---

## 1. Lo que más se nota

### 1.1 La pantalla inicial hace esperar 2,5 segundos ✅
Se muestra un tiempo fijo, aunque los datos ya estén listos. En la app instalada se ve cada vez que se abre.

Propuesta: quitarla en cuanto la página esté lista (con un mínimo corto para que no parpadee, unos 300 ms), o mostrarla solo la primera vez.

**Hecho:** dura lo que su animación (latido y nombre, 1,7 s) y se funde en 0,3 s: 2 s en total, antes 2,5. Sigue saliendo solo una vez por sesión.

### 1.2 Las gráficas se dibujan con cada punto ✅
En Tensión, con 3 años, se dibujan más de 6.500 puntos (dos líneas) con su forma, aunque en móvil casi no se distinguen; los cálculos (estados, límites, media) se repiten en cada gráfica y al cambiar de pestaña.

Propuesta:
- Con muchos registros, dibujar los puntos normales en una sola capa ligera y mantener aparte solo los de aviso y alerta.
- Quitar la animación de entrada de las líneas.
- Calcular los estados una sola vez (ya se calculan para la tabla) y reutilizarlos en las gráficas; la regla del peso compara cada registro con todos los anteriores, y con años de datos se nota.
- Guardar el resultado de cada gráfica para que volver a ella sea inmediato.

**Hecho:** con muchos registros, los puntos normales van en un único trazo y solo los de aviso y alerta se dibujan uno a uno; la línea principal ya no se anima; los estados se calculan una sola vez para tabla y gráficas. No se ha hecho lo de guardar cada gráfica: con lo anterior ya no compensa.

### 1.3 Se descarga todo el código de golpe ✅
Las gráficas, Ajustes y el formulario van en el mismo fichero que Registros.

Propuesta: cargar las gráficas y Ajustes solo al abrirlos (y adelantarlos en segundo plano cuando el móvil esté libre, para que al tocarlos ya estén).

**Hecho:** así se cargan; al abrir la app se descargan 963 KB en vez de ~1,45 MB.

---

## 2. Los datos crecen sin límite

### 2.1 Se piden todos los registros siempre (en parte ✅)
Al abrir la web y **cada vez que se guarda o edita algo**, se vuelven a pedir todos los registros y eventos. Con 3 años son 458 KB cada vez.

Propuesta:
- Al guardar o editar, actualizar solo ese registro en pantalla, sin volver a pedirlo todo.
- A medio plazo, abrir con los últimos meses y pedir lo antiguo solo cuando se elija «Todo» o se busque.

**Hecho:** al guardar, editar o borrar se actualiza solo ese registro. Pendiente: abrir solo con los últimos meses (cambia cómo funcionan «Todo», los filtros y la regla del peso; mejor cuando haya muchos más datos).

### 2.2 Los datos viajan dos veces en la página inicial (medido, se deja)
Los registros van dentro del HTML y, además, la tabla y las tarjetas ya dibujadas. Por eso la página pesa 333 KB con pocos datos y 837 KB con 3 años.

Propuesta: revisar qué se dibuja en el servidor (solo lo visible) y enviar los registros sin campos que no se usan.

**Medido:** comprimida, la página ocupa 25 KB; casi todo el peso son las 50 primeras filas ya dibujadas (iconos y clases). No compensa tocarlo ahora.

### 2.3 La base de datos no tiene índices por fecha ✅ (falta lanzar la migración)
Las consultas ordenan y filtran por fecha, pero no hay índice en la fecha de los registros ni de los eventos. Con pocos datos no se nota; con miles, sí.

Propuesta: añadir esos índices (una migración pequeña, que lanzarías tú).

**Hecho:** migración `20261208100000_add_date_indexes` (solo crea dos índices; no toca datos). Hay que lanzarla en Supabase.

### 2.4 La tabla bajo cada gráfica ✅
Cada gráfica dibuja también su tabla con 50 filas, aunque esté fuera de la pantalla.

Propuesta: dibujarla cuando se acerque al verla, o con menos filas al principio.

**Hecho:** el navegador no la dibuja hasta que se acerca a la pantalla. Además, Registros ya no se desmonta al abrir una gráfica: volver a él es casi inmediato.

---

## 3. Red y servidor

### 3.1 Cada petición da dos saltos
Navegador → web (Vercel) → API (Vercel) → base de datos. Las dos están en Fráncfort.

**Medido:** la API responde en unos 0,3 s sin tocar la base de datos.

Propuesta: comprobar en qué región está la base de datos de Supabase; si no es Fráncfort, cada consulta añade tiempo. Valorar mantener la API «despierta» si el arranque en frío resulta ser lo que más tarda (punto 0).

### 3.2 La caché de la app no se limpia nunca ✅
El service worker guarda cada versión del código y nunca borra las antiguas: el espacio ocupado en el móvil crece con cada despliegue.

Propuesta: guardar solo la versión actual y borrar la anterior al actualizar.

**Hecho:** al abrir la app se borran los ficheros guardados hace más de 30 días (si aún se usan, se vuelven a descargar).

### 3.3 Tres peticiones en paralelo al abrir
Registros, eventos y umbrales se piden por separado.

Propuesta: valorar una sola petición que lo devuelva todo, si la medición de producción muestra que compensa.

---

## 4. Detalles

### 4.1 Efectos visuales costosos en móvil ✅
Hay difuminados de fondo (`backdrop-blur`) y animaciones que no paran (el aviso de «Desliza para ver más» parpadea siempre). En móviles modestos gastan batería y fluidez.

Propuesta: quitar el difuminado en móvil y dejar que el aviso parpadee solo unos segundos.

**Hecho:** la cabecera del móvil ya no difumina lo de detrás (fondo casi opaco) y las flechas de «Desliza para ver más» parpadean tres veces.

### 4.2 Respuesta al tocar
Falta medir cuánto tarda en reaccionar la gráfica al tocar un punto en móvil (la barra con los datos) con muchos registros.

Propuesta: medirlo y, si pasa de 100 ms, que al tocar se redibuje solo la barra.

---

## Cómo se comprobará

Al acabar cada bloque, repetir las mediciones de arriba (mismos datos y mismo móvil simulado) y las de producción, y apuntarlas en esta tabla. Objetivo: **abrir cualquier gráfica en menos de 0,5 s en móvil con 3 años de datos** y abrir la app sin esperas fijas.

---

## Orden sugerido

1. **0**: medir en producción, para saber cuánto pesa la red y el arranque en frío.
2. **1.1**: la pantalla inicial (rápido y se nota cada día).
3. **1.2** y **1.3**: gráficas y código, lo que más tarda en móvil.
4. **2.1** y **2.3**: dejar de pedirlo todo e índices, antes de que los datos crezcan.
5. **3**: según lo que salga del punto 0.
6. **2.2**, **2.4** y **4**.
