# Mejoras — séptima revisión: el tema (claro y oscuro)

Revisión solo del tema: cómo está hecho, cómo se aplica y cambia, qué componentes lo siguen y cuáles no, si cada color es correcto y si los colores combinan entre sí. Base:
- **Inventario** de las 45 variables de color de `globals.css` y de dónde se usa cada una.
- **Contraste calculado** (WCAG) de 32 parejas de colores en cada tema. El mínimo es 4,5:1 para texto y 3:1 para líneas, bordes y botones.
- **Capturas** de 23 pantallas en claro y en oscuro, en móvil (390 px) y escritorio (1366 px), con la API simulada de 6 meses de datos. Incluyen el login, el formulario, los avisos, las tarjetas, la tabla, los diálogos, el menú, las gráficas, los ajustes y el cambio de tema sin recargar.

En resumen: el mecanismo funciona bien (no parpadea al cargar, el cambio es suave y casi todo usa variables). Los problemas están en tres sitios:
- **Bordes de los campos invisibles** en modo claro.
- **Colores de estado con poco contraste**, también en modo claro.
- **Dos temas que no parecen la misma app.**

---

## Cómo funciona hoy

- **Dónde se guarda:** en una cookie `theme` (`light` o `dark`) del dispositivo, durante un año.
- **Al cargar:** el servidor lee la cookie y pone la clase en `<html>`. La página llega ya con su tema, sin parpadeo.
- **Al cambiar:** `ThemeProvider` cambia la clase y `color-scheme` (los selectores de fecha y hora del navegador también cambian). Desactiva las transiciones durante el cambio y, si el navegador lo admite, hace un fundido de toda la página. Funciona igual desde el menú lateral, el login y Ajustes → Apariencia.
- **Colores:** casi todos salen de variables CSS (`--background`, `--card`, `--primary`, `--metric-warning`…) definidas dos veces en `globals.css`, una para cada tema. `tailwind.config.ts` las convierte en clases (`bg-card`, `text-metric-alert`…). Fuera de las variables solo hay 6 colores fijos: velos negros de los diálogos, un `text-white` en la pantalla de carga, anillos `ring-black/5` y los bordes de los avisos.

**Lo comprobado que funciona:** los dos temas se aplican en todas las pantallas revisadas, las variantes `dark:` funcionan y, al cambiar de tema sin recargar, la página entera cambia, avisos incluidos.

---

## 1. Fallos

### 1.1 En modo claro, los campos no tienen borde ✅
Los campos usan la clase `border-input`, que toma el color de `--input`. En claro, `--input` es **blanco**, el mismo color que la tarjeta, así que el borde no se ve. Los campos solo se distinguen por un fondo casi blanco (`#f8fafc` sobre `#ffffff`, contraste 1,04:1). Por eso, en el formulario, al editar y en los umbrales, los campos vacíos parecen desactivados o parte del fondo. En oscuro sí se ven.

Pasa en login, formulario nuevo, editar, umbrales, recordatorio, el botón "volver" del diálogo de eliminar y el lápiz de editar.

**Hecho:** `--input` es gris (`#cbd5e1`) en claro y todos los campos lo usan. Corrección a lo dicho arriba: en el formulario y al editar había un borde muy tenue (usaban otra variable); donde no había ninguno era en el login, los umbrales, el recordatorio y los botones de contorno.

### 1.2 El final del logo desaparece en la pantalla de carga en oscuro ✅
El degradado del logo y del texto "Vital" termina en `--vital-main`, que es azul marino también en oscuro: sobre el fondo oscuro tiene un contraste de 1,13:1 y se pierde. La variable no tiene valor propio para el tema oscuro.

**Hecho:** `--vital-main` tiene valor claro en el tema oscuro.

### 1.3 Los avisos no llevan su borde de color ✅
Los avisos ("Registro guardado…") tienen configurado un borde izquierdo de color por tipo (gris, rojo o azul), pero no se ve. El estilo en línea `border: 1px solid hsl(var(--border))` no es válido, porque `--border` es un color hexadecimal, no unos valores HSL. Además, en claro el aviso es blanco sobre un fondo casi blanco y solo lo separa la sombra.

**Hecho:** quitado el estilo no válido; borde izquierdo verde (guardado), rojo (error) o azul (información) y fondo de tarjeta.

### 1.4 La barra del sistema y la app instalada no siguen el tema ✅
- **Barra de estado del móvil** (`theme-color`): sigue el tema **del teléfono**, no el elegido en la app. Con la app en claro y el móvil en oscuro, la barra sale oscura.
- **App instalada** (`manifest`): el fondo y el color del sistema son siempre oscuros (`#020617`), así que al abrirla en claro arranca con un destello oscuro.

**Hecho:** la barra del sistema sigue el tema de la app, al cargar y al cambiar. La app instalada (`manifest`) se queda igual: solo admite un color y el sistema lo guarda al instalar.

### 1.5 Restos internos que no siguen el tema ✅
El componente de avisos recibe el tema solo al cargar la página y no se entera de los cambios. Hoy no se nota porque los colores van por variables, pero el botón de cerrar de los avisos que no se cierran solos (registros rechazados) puede salir con el tema anterior.

**Hecho:** los avisos leen el tema actual.

---

## 2. Contraste

### 2.1 Modo claro: los valores en aviso y alerta se leen mal ✅
| Qué | Color | Contraste | Mínimo |
|---|---|---|---|
| Valor en **aviso** (naranja), p. ej. "⚠ 93" | `#f59e0b` sobre blanco | **2,15** | 4,5 |
| Valor en **alerta** (rojo) | `#ef4444` sobre blanco | 3,76 | 4,5 |
| Valor en alerta en la fila resaltada | sobre `#f1f5f9` | 3,44 | 4,5 |
| Borde verde de registro normal | `#10b981` | 2,54 | 3 |

Son justo los valores más importantes de la app. En oscuro todos pasan con margen (de 5,3 a 10,7). Arreglo: tonos más oscuros solo en claro, por ejemplo ámbar 700 (`#b45309`, 5,0:1), rojo 600 (`#dc2626`, 4,8:1; en la fila resaltada se queda en 4,4, así que mejor rojo 700) y esmeralda 600 para el borde (3,8:1).

**Hecho:** aviso `#b45309`, alerta `#b91c1c` y borde verde `#059669` en claro.

### 2.2 Modo claro: varios colores de evento no se ven bien ✅
En las gráficas, cuatro de los ocho colores de evento no llegan a 3:1 sobre blanco: Analítica (2,54), Pruebas de imagen (2,54), Agudización (2,88) y Otro (**2,05**). En oscuro pasan todos.

**Hecho:** paletas nuevas en los dos temas, buscadas por cálculo: contraste de 3:1 o más y todos los pares distinguibles, también con daltonismo (antes fallaba en los dos temas). Cambian bastante algunos tonos (analítica morado, agudización marrón o teja, hospitalización rosa).

### 2.3 Modo oscuro: botones que se funden con la tarjeta ✅
| Qué | Contraste | Mínimo |
|---|---|---|
| Texto blanco del botón principal azul ("Entrar", "Guardar" en Ajustes) | 3,68 | 4,5 |
| Botón **Guardar** del formulario (`#1e293b`) frente a la tarjeta (`#0f172a`) | **1,22** | 3 |
| Botón **Eliminar** (`#7f1d1d`) frente a la tarjeta | 1,78 | 3 |

El Guardar del formulario apenas se distingue de la tarjeta hasta que pasas el ratón (entonces se vuelve azul).

**Hecho:** azul `#2563eb` para el botón principal y para Guardar; Eliminar `#dc2626`. Los textos de error usan el rojo de alerta.

### 2.4 Texto secundario sobre gris, justo en claro ✅
El texto gris sobre el fondo gris claro (etiquetas, pestañas inactivas, fila resaltada) da 4,34:1, casi en el límite. En oscuro, 5,71.

**Hecho:** texto secundario `#5b697e`.

---

## 3. Armonía

### 3.1 Los dos temas no parecen la misma app ✅
En claro el color de acción es **azul marino casi negro**; en oscuro es **azul intenso**. Cambian a la vez el logo del menú, el botón "Entrar", el idioma activo, el icono de búsqueda activo, las casillas, el anillo de foco y los iconos de las tarjetas de Ajustes. El tema oscuro tiene un color de marca y el claro no: parecen dos diseños distintos.

Propuesta: un mismo color de acción en los dos temas, más oscuro en claro y más luminoso en oscuro. Puede ser el azul (dar color también al claro) o el marino (quitarlo del oscuro). Lo enseñaría con capturas antes de decidir.

**Hecho:** el mismo azul `#2563eb` como color de acción en los dos temas (botones, Guardar, selección y anillo de foco).

### 3.2 El mismo botón cambia de aspecto ✅
- **Guardar:** en claro, marino en todas partes. En oscuro, **gris** en el formulario y al editar, y **azul** en Ajustes.
- **Eliminar:** en claro, rojo vivo en **cada fila** de la tabla y en cada tarjeta, una columna entera de botones rojos que llama más la atención que los datos. En oscuro, rojo muy oscuro, casi apagado. Propuesta: en las filas, un botón discreto (contorno o icono rojo) y el rojo lleno solo en el diálogo de confirmar.
- **Lápiz de editar:** blanco con borde invisible en claro (por 1.1) y negro en oscuro.

**Hecho:** en filas y tarjetas, editar y eliminar tienen el mismo aspecto (lápiz con contorno, papelera roja sin relleno); el rojo lleno queda en el diálogo de confirmar. Guardar ya es azul en todas partes desde 3.1.

### 3.3 En la gráfica de tensión se invierte el protagonismo ✅
En claro la **sistólica** es la línea oscura y fuerte, y la diastólica la clara. En oscuro es al revés: la sistólica es gris apagado (`#637391`) y la **diastólica** blanca brillante. Pasa lo mismo con los puntos de la leyenda y de las estadísticas. La línea principal debería ser la más visible en los dos temas.

**Hecho:** en oscuro la sistólica es la línea clara (`#e2e8f0`) y la diastólica la apagada (`#64748b`).

### 3.4 Los eventos tienen un color en la gráfica y otro en el historial ✅
Desde MEJORAS-5, cada tipo de evento tiene su color en las gráficas (quimioterapia lila, visita azul…). En el historial y en las tarjetas, todos los eventos siguen en **azul cielo** (`#41b9ff`, con contraste de 2,19 sobre blanco). Al pasar el ratón por la nota de un evento sale un fondo **lila** (`--event-chemo-muted`), que no tiene que ver con ninguno de los dos. Propuesta: usar en el historial el mismo color por tipo que en las gráficas.

**Hecho:** las filas y tarjetas de evento usan el color de su tipo (borde, fondo suave, iconos). Quitadas las variables del lila.

### 3.5 Todos los grises de fondo son el mismo ✅
Los fondos de pestaña, fila resaltada, botón secundario, chip de contexto, campo (en oscuro) y borde (en oscuro) son **el mismo gris**: `#f1f5f9` en claro y `#1e293b` en oscuro. Por eso, en oscuro, la fila resaltada, los campos, las etiquetas y los bordes se confunden. En claro, las pestañas y la fila resaltada también. Con dos o tres niveles distintos (fondo de la página, superficie, campo y resaltado) cada cosa tendría su sitio.

**Hecho:** en oscuro, niveles separados para tarjeta (`#121c30`), fila resaltada (`#19253b`), etiquetas y pestañas (`#25324a`), borde (`#2c3a54`) y borde de campo (`#45556f`); la barra del sistema usa el nuevo color de tarjeta. En claro se mantienen los grises que había (la variante suave solo cambiaba la fila resaltada, y apenas se veía).

### 3.6 Detalles ✅
- **Diálogos:** en oscuro usan el fondo de la página (`#020617`), más oscuro que las tarjetas que tapan. En claro pasa lo mismo con un gris muy claro. Lo normal es que un diálogo sea una superficie, como una tarjeta.
- **Pestañas en oscuro:** la pestaña activa (Medición/Evento, tarjetas/lista, Ajustes) es la más **oscura**, al revés que en claro, donde la activa es la más clara.
- **Sombras:** las tarjetas de estadísticas y los avisos tienen sombra en claro y nada en oscuro, donde una sombra no se ve. En oscuro se separan solo por el borde, que tiene un contraste de 1,22.

**Hecho:** los diálogos usan el color de tarjeta; la opción activa de pestañas y selectores es siempre más clara que su fondo. Las sombras se quedan igual: en oscuro la separación la dan los bordes, ya más visibles desde 3.5.

### 3.7 El fondo se ve muy plano ✅
Un solo color de fondo en todas las pantallas, también en el login.

**Hecho:** capa fija de fondo en el login, la app y la página de error, con ocho fondos a elegir en Ajustes → Apariencia (Aurora, Cuadrícula, Aurora y cuadrícula —por defecto—, Foco, Milimetrado, Atardecer, Panal y Atardecer y panal). Se guarda en cada dispositivo.

### 3.8 Color de acción a elegir ✅
**Hecho:** en Ajustes → Apariencia se elige entre jade, petróleo, azul (por defecto), violeta, ciruela, frambuesa, pizarra y neutro (casi negro en claro, casi blanco en oscuro), ordenados por tono y con los grises al final. Se guarda en cada dispositivo; los fondos no cambian.

---

## 4. Lo que falta

### 4.1 Opción "Automático" ✅
Solo hay claro y oscuro, y la primera vez siempre sale en claro, aunque el móvil esté en oscuro. Una tercera opción, "Automático" (seguir al sistema, y que sea la de por defecto), resolvería además lo de la barra del sistema (1.4) cuando se elige.

**Hecho:** opción «Automático» en Ajustes → Apariencia, por defecto para quien no haya elegido tema; sigue los cambios del dispositivo sin recargar. Los dispositivos que ya usaban la app tienen guardado un tema fijo y hay que elegirlo una vez.

### 4.2 Botón de tema más claro ✅
El botón de sol y luna del menú no dice en qué tema estás ni a cuál vas a cambiar. Solo tiene el texto oculto "Tema", y no lleva `aria-pressed` ni un `title` como los demás botones.

**Hecho:** el botón dice «Cambiar a tema oscuro» o «Cambiar a tema claro» (texto al pasar el ratón y para lectores de pantalla).

---

## 5. Limpieza ✅

- **Variables y clases sin uso:** `--btn-clear`, `--btn-clear-foreground`, `--btn-clear-hover`, `--btn-delete`, `--btn-delete-foreground` y, en `tailwind.config.ts`, `vital.success`, `vital.warning` y `vital.danger` (colores fijos que nadie usa) y el alias `save`.
- **Nombres antiguos:** `--event-chemo` es el azul de todos los eventos y `--event-chemo-muted` es lila. Quedan de cuando solo había quimioterapia.
- **Comentarios equivocados en `globals.css`:** "Blue-700" junto al color de Otro, "Blue-400" en un gris (`#637391`), "Slate-400" en un `#cbd5e1` (que es Slate-300)…
- **Configuración en dos sitios:** Tailwind 4 con la configuración antigua (`tailwind.config.ts` y `@config`) y `tailwindcss-animate`. Se podría pasar todo a `@theme` en `globals.css` y tener los colores en un solo archivo. Es opcional y conviene hacerlo junto con 3.1 y 3.5, que tocan los mismos colores.

**Hecho:** quitadas las variables y clases sin uso y corregidos los comentarios. El alias `save` se queda porque es el que usan los botones. No se ha pasado la configuración a `@theme` (opcional: no cambia nada a la vista).

---

## Orden sugerido

1. **1.1** a **1.4**: fallos, rápidos y sin cambiar el aspecto general.
2. **2.1** a **2.4**: contraste de los estados, los eventos y los botones (sobre todo 2.1).
3. **3.1** y **3.5**: decidir el color de acción y los niveles de gris, **con capturas de dos o tres opciones** antes de aplicar nada. Después **3.2**, **3.3**, **3.4** y **3.6**, que dependen de esa decisión.
4. **4.1** y **4.2**: opción Automático y botón de tema.
5. **5**: limpieza, junto con el paso 3.

### 3.9 Tono de la app y logo ✅

**Hecho:** en Ajustes → Apariencia → Tono se elige azulado (por defecto), gris o verde: cambia fondo, tarjetas, menú y bordes, no las alertas, gráficas ni eventos. El menú y el splash comparten logo (azul → turquesa, igual en los dos temas) y los iconos de la app usan los mismos colores.
