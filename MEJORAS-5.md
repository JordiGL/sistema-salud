# Mejoras — quinta revisión

Revisión visual de la web compilada (build de producción) contra una API simulada con unos 6 meses de datos inventados (134 registros y 13 eventos), con capturas en móvil (390 px) y escritorio (1366 px), en modo claro y oscuro: login, inicio, formulario, filtros, tabla, edición, menú, gráficas de tensión, peso y CA125, y las tres pestañas de Ajustes. Sin errores en la consola del navegador. MEJORAS-4 está completa.

En el código no hay nada importante pendiente tras MEJORAS-4: esta revisión es sobre todo de uso.

---

## 1. Gráficas

### 1.1 En móvil, la gráfica de tensión con muchos registros no se lee ✅
Con todos los registros (el filtro por defecto) en 390 px de ancho, los puntos (radio 4 con borde de 2 px) se pisan unos a otros y, con la línea de 3 px, la diastólica se convierte en manchas inclinadas. En escritorio se ve bien.

Opciones: puntos más pequeños (o sin puntos, solo la línea) cuando hay muchos por píxel, y que en móvil la gráfica empiece en los últimos 30 o 90 días.

**Hecho:** con más de 40 registros en móvil (200 en escritorio) todas las gráficas dibujan solo la línea, más fina; el punto sigue saliendo al tocar y los eventos se siguen marcando. No se ha cambiado el periodo por defecto, para no ocultar datos en la tabla ni en las estadísticas.

### 1.2 La leyenda de eventos repite el mismo color ✅
Encima de la gráfica aparecen seis tipos de evento (Quimioterapia, Analítica, Visita médica…) con el mismo punto azul, y en la gráfica todos son la misma línea azul: la leyenda ocupa tres líneas en móvil y no ayuda a distinguir nada. O un color por tipo, o una sola entrada "Eventos" (el tipo ya sale en el aviso al tocar el punto).

**Hecho:** un color por tipo de evento (línea, cuadrado, leyenda y aviso), con variantes para modo claro y oscuro. Con ocho tipos no todos los pares se distinguen igual de bien (sobre todo con daltonismo): el nombre sale al tocar el punto. Además, con la gráfica densa las líneas de los eventos son más finas y tenues.

### 1.3 Las tablas bajo las gráficas mezclan los eventos ✅
En la tabla de Tensión o de Peso, cada evento ocupa una fila (en azul) con el tipo en la columna de la medición ("Quimioterapia" en la columna Tensión) y el resto vacío. Con eventos cada dos semanas, son muchas filas sin datos de esa medición. Se podrían quitar de esas tablas (se siguen viendo en la gráfica y en el historial) o dejarlas solo con el filtro de eventos activado.

**Hecho:** las tablas bajo las gráficas solo llevan registros de esa medición. Los eventos siguen en la gráfica y en el historial.

### 1.4 Peso: estadísticas y unidad ✅
- Peso muestra mínimo y máximo, pero no la media ni el último valor, que es lo que más interesa en el peso.
- "Kg" con mayúscula en el título ("Control de Peso (Kg)") y en las tarjetas; la unidad es "kg".

**Hecho:** Peso muestra mínimo, máximo, media (con un decimal) y último valor, según los filtros aplicados; en móvil, en dos filas. La unidad es "kg".

### 1.5 Aviso que se queda abierto (descartado)
En la captura de Peso en móvil, al llegar desde el menú quedaba abierto el aviso de un punto ("14/7/2026 · Analítica"), probablemente porque el toque en el menú llega también a la gráfica. Hay que confirmarlo en un móvil de verdad.

**Comprobado en un móvil:** no queda ningún aviso abierto; no se cambia nada.

---

## 2. Formulario de registro

### 2.1 El aviso "Indica al menos una medición" sale debajo de Tensión ✅
Parece que la tensión está mal, cuando el problema es que no hay ningún valor; en escritorio, además, ocupa tres líneas en una columna estrecha. Debería ir junto al botón Guardar, como aviso de todo el formulario.

**Hecho:** sale encima de los botones, en el formulario nuevo y en el de editar, y desaparece al escribir un valor.

### 2.2 Los ejemplos parecen valores ✅
Los campos vacíos muestran ejemplos (`35.5`, `120/80`, `80`, `98`, `75.5`) con el mismo tipo de letra y casi el mismo color que un valor escrito: a primera vista parece que el formulario ya está relleno. Mejor un tono más claro o "Ej: 120/80".

**Hecho:** ejemplos en cursiva y más tenues ("Ej:" delante no cabía en los campos estrechos de escritorio).

### 2.3 Orden de los campos ✅
CA125 va primero y Tensión después, aunque la tensión se mide casi a diario y el CA125 de vez en cuando. Propuesta: Tensión, Pulso, SpO2 y CA125 al final.

**Hecho:** el mismo orden (Tensión, Pulso, SpO2, CA125 y después Peso) en toda la web: formularios, tabla, tarjetas, menú lateral, filtro de tipo y exportaciones CSV y XML.

### 2.4 Pestañas Medición/Evento sin texto en móvil ✅
En móvil solo se ven dos iconos (una línea y un calendario) para elegir entre medición y evento; en escritorio llevan texto. Con texto corto también en móvil se entiende mejor.

**Hecho:** las dos pestañas llevan texto; en móvil van en una segunda línea, a todo el ancho.

---

## 3. Textos ✅

- Login: "Acceso Admin" y "para gestionar registros" vienen de cuando había modo invitado; ahora el único acceso es este. Algo como "Vital.ai" / "Inicia sesión para ver tus registros".
- Barra lateral: "ADMINISTRADOR" bajo el nombre ya no distingue nada (solo hay un usuario). Se puede quitar o poner el correo.
- "MENU" sin tilde (en castellano, "MENÚ"; en catalán "MENÚ" también).
- "SPO2" en las etiquetas: lo correcto es "SpO2" (con mayúsculas por CSS se pierde la "p" minúscula).

**Hecho:** login con "Vital.ai" / "Inicia sesión para ver tus registros"; quitado "Administrador" de la barra lateral; "MENÚ"; "SpO2" y "kg" se escriben así aunque la etiqueta vaya en mayúsculas.

---

## 4. Detalles visuales ✅

- En la tabla del historial, el lápiz de editar de los eventos es gris claro y parece desactivado, a diferencia del de los registros.
- Al pasar el ratón por una fila de la tabla en modo oscuro, las etiquetas de contexto ("Post-Drenaje") se funden con el fondo de la fila.

**Hecho:** el lápiz de los eventos es igual que el de los registros; las etiquetas de contexto y lugar tienen un fondo distinto del de la fila resaltada.

---

## 5. Funcionamiento

### 5.1 Las copias de seguridad no avisan si fallan ✅
La copia diaria deja el resultado en `api-app/backups/backup.log`, pero si falla (sin conexión, contraseña cambiada en Supabase…) nadie se entera. Se podría guardar la fecha de la última copia correcta y mostrarla en Ajustes, o que la tarea programada muestre una notificación de Windows si falla.

**Hecho:** la tarea ejecuta `scripts/run-backup.ps1`, que muestra un aviso de Windows si la copia falla. Hay que volver a crear la tarea con `scripts\schedule-backup.ps1`.

---

## Orden sugerido

1. **1.1** gráfica de tensión en móvil (lo que más se nota).
2. **2.1** y **2.2** formulario.
3. **1.2**, **1.3** y **1.4** gráficas.
4. **3** textos y **4** detalles (rápido, en un solo cambio).
5. **2.3**, **2.4** y **5.1**.
6. **1.5** si se confirma en el móvil.
