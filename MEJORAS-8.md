# Mejoras — octava revisión: las gráficas

Revisión solo de las gráficas (Tensión, Pulso, Oxígeno, CA125 y Peso). Base: el código de `components/charts` y capturas en móvil y escritorio con la API simulada de 6 meses de datos. La API simulada no filtra por fechas, así que el efecto de «7 días» y «30 días» sobre las líneas no se ha revisado en las capturas.

En resumen: funcionan y son coherentes entre sí, pero **con muchos registros cuesta leerlas**, y **no ayudan a ver qué valores están fuera de límites**.

---

## 1. Pueden confundir

### 1.1 La línea suavizada inventa valores ✅
Las líneas son curvas (`monotone`). Entre dos mediciones separadas por semanas se dibuja una onda suave que parece una evolución medida. Propuesta: líneas rectas entre puntos.

**Hecho:** líneas rectas de una medición a la siguiente.

### 1.2 Los eventos parecen mediciones ✅
Cada evento se dibuja como un cuadrado **sobre la línea**, a una altura calculada entre las mediciones vecinas (en tensión, uno en cada línea). Parece un valor medido ese día y no lo es. Propuesta: marcar el evento solo en el eje de las fechas (o arriba), sin valor.

**Hecho:** los eventos ya no tienen valor ni forman parte de la línea: van en una franja propia encima de la gráfica, con su propio cuadro, que no se mezcla con el de las mediciones.

### 1.3 No se ve qué mediciones están fuera de límites ✅
En la tabla los valores en aviso y alerta se destacan; en la gráfica todos los puntos son iguales. Propuesta: pintar esos puntos en naranja o rojo, con forma distinta para no depender solo del color.

**Hecho:** triángulo naranja (aviso) y rombo rojo (alerta), con el mismo criterio que la tabla, incluidas la subida de CA125 y la pérdida de peso. Se ven también con muchos puntos.

### 1.4 Las líneas de límite no dicen qué son ✅
Son rayas discontinuas naranjas y rojas sin nombre ni leyenda, y se confunden con las rayas verticales de los eventos. Propuesta: una etiqueta con el valor («Alerta 139») o una banda suave de zona.

**Hecho:** líneas más tenues y el valor de cada límite a la derecha, en su color; a la izquierda, una escala regular con más marcas.

---

## 2. Se leen mal

### 2.1 Las rayas de los eventos tapan los datos ✅
Con un evento cada dos semanas hay más rayas verticales de color que datos, sobre todo en móvil. Propuesta: rayas mucho más tenues o solo marcas en el eje, y poder ocultar cada tipo tocando la leyenda.

**Hecho:** la línea vertical de un evento solo se dibuja mientras se señala en la franja, o todas si se marca «Líneas de eventos» en el engranaje (se recuerda en el dispositivo). Los eventos de un mismo día comparten cuadrado, partido entre sus colores. Pendiente: ocultar tipos desde la leyenda, si se quiere.

### 2.2 Con muchos registros la línea es un serrucho ✅
Con unas decenas de mediciones en móvil la línea se vuelve una mancha. Las medias semanales solo aparecen a partir de 365 registros. Propuesta: que dependa del ancho de pantalla (media por semana antes en móvil), o abrir por defecto en los últimos 30 o 90 días.

**Hecho:** cuando los puntos no caben (unos 40 en móvil, 200 en escritorio), cada medición es un punto suelto y la línea es la media de cada 14 días. Los valores fuera de límites siguen marcados. Sustituye a las medias semanales, que los escondían.

### 2.3 Escalas del eje vertical ✅
- Tensión y Pulso usan un rango fijo amplio (40–200 y 40–180): los datos ocupan menos de la mitad del alto.
- Las marcas son irregulares (40, 75, 110, 145, 180, 200).

Propuesta: ajustar el rango a los datos y a los límites, con marcas redondas.

**Hecho:** el eje se ajusta a los datos y a los límites cercanos, con marcas redondas; CA125 sigue partiendo de 0. La saturación ya no oculta valores por debajo de 90.

### 2.4 Eje de fechas ✅
En móvil solo salen la primera y la última fecha, y nunca el año. Propuesta: tres o cuatro marcas, con el mes escrito («sep», «oct») en rangos largos.

**Hecho:** hasta 4 fechas en móvil y 7 en escritorio; a partir de unos 100 días, meses con su año.

### 2.5 El cuadro al tocar un punto ✅
En móvil tapa buena parte de la gráfica, no dice el día de la semana y la barra que separa fecha y hora casi no se ve.

**Hecho:** en móvil ya no flota sobre la gráfica: es una barra que ocupa el sitio de la leyenda, con el día de la semana, la hora, el valor y, en pequeño, contexto y notas (enteras: con una nota larga la barra crece). En escritorio se mantiene el cuadro flotante.

---

## 3. Lo que falta

### 3.1 Último valor y cambio ✅
Solo Peso muestra «Último». En CA125 se ven mínimo y máximo, cuando lo importante es el último valor y cuánto ha cambiado respecto al anterior. Propuesta: «Último» en todas, con la diferencia respecto al anterior.

**Hecho:** todas muestran primero «Último», con la diferencia respecto al registro anterior de los que se ven (según periodo y filtros), sin color.

### 3.2 La regla de pérdida de peso no se ve ✅
Los umbrales de peso (pérdida respecto al máximo de los últimos días) no aparecen en su gráfica.

**Hecho:** dos líneas discontinuas muestran, en cada fecha, por debajo de qué peso salta el aviso o la alerta, con su número a la derecha y la regla explicada debajo. Además, si no hay ningún peso en el periodo, ahora se compara con el último anterior (antes no se avisaba), también en las notificaciones.

---

## 4. Detalles

### 4.1 La silueta de carga no coincide ✅
Mientras carga se dibujan filtros que luego no aparecen (están tras la lupa), y la página da un salto.

**Hecho:** la silueta muestra el periodo y el botón de filtros, como la gráfica.

### 4.2 Filtros ✅
Al cerrar la lupa se borran. En móvil ya se ven bien; queda decidir si el periodo se deja siempre visible.

**Hecho:** periodo siempre visible (7, 15, 30 días o todo); momento del día y contexto o lugar también a la vista si caben, y si no, dentro del botón de filtros, junto a líneas de eventos y «Restablecer». Cerrarlo no borra nada y un punto avisa de que hay un filtro. Descargar va en la cabecera de la tabla de registros, como en Registros.

---

## Orden sugerido

1. **1.1** y **1.2**: son los que pueden llevar a leer mal un dato.
2. **1.3**, **1.4** y **2.1**: límites y eventos, **con capturas de dos o tres opciones** antes de aplicar.
3. **2.2** a **2.5**: escalas, fechas y densidad.
4. **3.1** y **3.2**.
5. **4**.
