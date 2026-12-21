# Mejoras — vigésimo novena revisión: subir un PDF de análisis

Objetivo: elegir el PDF de una analítica, que Vitalai lea los resultados, **repasarlos y corregirlos**, y guardarlos de una vez. Sin copiarlos a mano.

**Estado:** hecho y publicado (21 dic 2026). Probado en la web con un PDF de verdad. Lo que ha cambiado respecto al plan está en el punto 12.

**Punto de partida (21 dic 2026):**
- Los análisis se apuntan a mano en «Nuevo registro», medida a medida.
- De serie hay tres que salen en un análisis de sangre: CA-125, HbA1c y glucosa. El resto (colesterol, hemoglobina…) son **medidas propias**, que hay que crear antes una a una.
- Ya existe el evento «Analítica».
- Un registro puede llevar todas las medidas que haga falta: cabe un análisis entero en uno.

**La regla principal: nada se guarda sin que lo hayas visto.** Leer mal un valor de salud es peor que no leerlo. Ante la duda, no se rellena y se dice.

---

## 1. Cómo se usa

1. En «Registros», junto a «Nuevo registro», el botón **«Subir un análisis»** (en el móvil, solo el icono). Abre directamente el selector de archivos.
2. Sale la pantalla de repaso, con lo que se ha encontrado.
3. Se corrige lo que haga falta, se quita lo que no interese y se pulsa «Guardar».
4. Se crea **un registro** con todos los valores y la fecha de la extracción, y el evento «Analítica».

Lo pueden hacer el propietario y los editores del perfil. Un lector no ve el bloque.

## 2. Quién lee el PDF

| | **A. El propio dispositivo** | **B. Una IA** |
|---|---|---|
| Cómo | La web saca el texto del PDF y busca los resultados con reglas | Se envía el PDF a un servicio, que devuelve los datos |
| **Privacidad** | **El PDF no sale del móvil o del ordenador** | Una empresa externa recibe el análisis entero, con nombre y datos personales |
| Formatos | Los que se hayan probado; en otros puede fallar | Casi cualquiera |
| PDF escaneado o foto | No | Sí |
| Si se equivoca | Suele dejar huecos: se ve | Puede dar un número creíble pero falso |
| Coste | Ninguno | Por cada PDF, más una clave que guardar |

**Elegida: la A.** Hoy [PRIVACIDAD.md](PRIVACIDAD.md) dice que no hay servicios externos, y esto lo mantiene. Los laboratorios repiten siempre el mismo formato: afinado para el tuyo, seguirá valiendo.

La pantalla de repaso es la misma en los dos casos. Si con tus PDF la A no basta, se puede cambiar solo quién lee, sin rehacer el resto. Si se eligiera la B, habría que preguntar antes de enviar cada archivo y cambiar PRIVACIDAD.md.

## 3. Cómo se leen los datos

Con `pdfjs-dist`, el lector de PDF de Firefox. Pesa bastante, así que se descarga solo al usar esta pantalla.

1. **Texto con su posición.** Un PDF no guarda tablas, sino palabras sueltas en un sitio de la página. Las filas se reconstruyen por su altura, y las columnas por su distancia al borde.
2. **Secciones** («Hematología», «Bioquímica», «Orina»), para saber de qué es cada fila.
3. **Cada fila:** nombre, resultado, unidad y valores de referencia.
4. **Nombre → medida**, con un diccionario en castellano y catalán, sin mirar acentos ni mayúsculas: «Colesterol LDL», «LDL-Colesterol» y «C-LDL» son la misma.
5. **Fecha**, la de la **extracción**, no la del informe. Si solo hay una y no se sabe cuál es, se avisa.

**Lo aprendido con una captura del análisis (21 dic 2026).** Manda sobre lo de arriba:
- **Cada prueba lleva su código LOINC** entre paréntesis: `HEMOGLOBINA (718-7)`. Es un código internacional, el mismo en todos los laboratorios. Las medidas se reconocen **por el código**; el nombre queda para los informes que no lo traigan. Además distingue solo los neutrófilos en % (`770-8`) de los contados (`751-8`), y la sangre de la orina.
- **El resultado va con punto y el rango con coma**, en la misma línea: `12.50` y `( 12,00 - 18,00 )`.
- **El laboratorio marca con flechas lo que está fuera de rango.** Sirve para comprobar la lectura: si la flecha y el número no cuadran, el resultado sale como dudoso.
- La fecha es la de «toma de la muestra» y se repite en cada apartado. Si hubiera dos distintas, no se elige ninguna.
- Una tabla puede seguir en la página siguiente sin repetir la cabecera, con los datos personales en medio.
- Un guion es una prueba sin resultado.
- El laboratorio escribe la «μ» de `μL` con la letra griega, y no con el símbolo `µ`: al comparar unidades son la misma.

**Lo que puede salir mal, y qué se hace:**

| Caso | Qué se hace |
|---|---|
| Coma decimal y punto de miles (`5,4`, `250.000`) | Se leen a la española. Si es dudoso, se marca |
| Otra columna con el **resultado anterior** | Se coge solo el actual. Si no se distingue, no se rellena |
| `<5`, `>1000` | No es un número exacto. Sale sin marcar, con el texto original, y decides tú |
| Glucosa o leucocitos **en orina** | No se mezclan con los de sangre: se descartan |
| Neutrófilos en % y en número | Son dos medidas distintas. Se distinguen por la unidad |
| Otra unidad (`mmol/L` en lugar de `mg/dL`) | Se convierte solo si la fórmula es conocida, y se enseñan las dos. Si no, no se marca |
| «Negativo», «Aislado», textos | No son números: van a la lista de lo no importado |
| Marcas del laboratorio (`*`, `H`, `↑`) | Se quitan del número |
| PDF escaneado, sin texto | «Este PDF es una imagen y no se puede leer», y se ofrece apuntarlo a mano |
| PDF con contraseña | Se pide. No se guarda |
| Más de 10 MB o de 20 páginas | No se abre |

## 4. La pantalla de repaso

Es la parte importante. De arriba abajo:

**Para quién y cuándo**
- El perfil en el que se va a guardar, bien visible: con varios es fácil subirlo al que no es. El nombre que pone en el PDF **no se enseña nunca**.
- Fecha y hora de la extracción, editables. Sin fecha en el PDF, el campo sale vacío y es obligatorio: no se pone la de hoy sin decirlo.

**Los resultados**, en tres grupos:

| Grupo | Qué hay | De entrada |
|---|---|---|
| **Las que ya llevas** | Medidas activas en el perfil | Marcadas |
| **Nuevas** | Se han reconocido, pero el perfil no las lleva | **Sin marcar** |
| **No importado** | Lo que no se ha entendido, tal como sale en el PDF | Plegado, para que no pase desapercibido |

Cada fila lleva una casilla, el nombre, el valor en un campo editable, la unidad y, debajo, en pequeño, **la línea original del PDF** para comparar sin abrirlo.

- **Lo dudoso** lleva aviso, con icono y texto, y sale sin marcar.
- Un valor imposible (fuera de los límites de la medida) sale en rojo y no deja guardar hasta corregirlo o quitarlo.
- Abajo, «Cancelar» y «Guardar 6 resultados», con el número de los marcados.
- Salir con cambios pregunta antes.

En el móvil, cada resultado en su bloque; en el ordenador, en una tabla.

**Antes de programarla, una maqueta con varias opciones.** Seguir [BLOQUES.md](BLOQUES.md), [INPUTS.md](INPUTS.md), [BOTONES.md](BOTONES.md), [BADGES.md](BADGES.md) y [ANIMACIONES.md](ANIMACIONES.md).

## 5. Las medidas nuevas

Un análisis trae entre 30 y 70 valores. **Cada medida nueva añade una pantalla al menú y una columna a la tabla**, así que marcarlos todos por defecto lo llenaría. Por eso salen sin marcar: se eligen los que interesan.

Al marcar una que el perfil no lleva:
- Se crea como medida propia, en el grupo «Análisis», con el nombre, la unidad y los decimales del catálogo.
- **Los avisos salen de los valores de referencia del PDF**, que son los de tu laboratorio, y se pueden editar antes de guardar. Se crean como aviso (ámbar), no como alerta.
- La próxima vez ya estará entre «Las que ya llevas».
- Si ya hay una archivada con el mismo nombre, se recupera en lugar de crear otra.
- CA-125, HbA1c y glucosa son de serie. Si están desactivadas, activarlas solo puede hacerlo el propietario; a un editor se le explica.

**Las medidas propias que ya tienes no cambian:** ni su unidad ni sus avisos. Si creaste «Colesterol» a mano, se usa esa.

**Límite:** hoy son 20 medidas propias por perfil. Con análisis se queda corto; se sube a **40**. Si se llega, se dice cuántas caben y no se guarda a medias.

**Catálogo de partida** (se amplía con lo que traigan tus PDF):

| Sección | Medidas |
|---|---|
| Hemograma | Hemoglobina, hematocrito, hematíes, leucocitos, neutrófilos, linfocitos, plaquetas |
| Bioquímica | Glucosa, urea, creatinina, filtrado glomerular, ácido úrico, sodio, potasio, calcio, albúmina, proteína C reactiva |
| Hígado | AST, ALT, GGT, fosfatasa alcalina, bilirrubina |
| Lípidos | Colesterol total, HDL, LDL, triglicéridos |
| Hierro y vitaminas | Hierro, ferritina, B12, ácido fólico, vitamina D |
| Otros | HbA1c, TSH, CA-125 |

## 6. Guardar

- **Un solo registro**, con todos los valores en la fecha de la extracción. Así en la tabla es una fila.
- **El evento «Analítica»** ese día, con una casilla para no crearlo. Si ya hay uno ese día, no se repite.
- **O todo o nada.** Medidas nuevas, registro y evento se guardan juntos en la API. Si algo falla no queda nada a medias, y lo repasado sigue en pantalla.
- **Repetidos.** Si ese día ya hay valores de esas medidas, se avisa y salen sin marcar: «Ya apuntado: 5,4». Subir dos veces el mismo PDF no duplica nada.
- **De dónde vino.** El registro queda marcado como «Análisis en PDF», como ya se hace con los aparatos. Si luego se corrige un valor, pasa a «a mano».
- **Sin conexión** se puede leer y repasar, pero no guardar: hacen falta los datos del perfil al día. Se dice, y no se pierde lo repasado mientras no se cierre.

**Avisos en el móvil: hay que cambiar algo.** Hoy cualquier registro fuera de rango manda una notificación, **sin mirar su fecha**: subir un análisis de hace dos años avisaría a toda la familia como si fuera de hoy. Los registros de más de 7 días no avisarán. Vale también para lo que se apunta a mano con fecha antigua.

## 7. Privacidad

| Dato | Qué pasa con él |
|---|---|
| El PDF | Se lee en el dispositivo. **No se sube ni se guarda** |
| Nombre, DNI, número de historia, médico | Ni se guardan ni se enseñan |
| Nombre del archivo | No se guarda: suele llevar el nombre de la persona |
| Lo que se ha marcado | Al perfil, con los mismos permisos que lo demás |
| Lo no importado | Se olvida al cerrar |

- Nada de esto va a los logs, tampoco si falla la lectura.
- PRIVACIDAD.md llevará un apartado que lo explique.
- **El repositorio es público: ningún PDF ni resultado real puede entrar en él**, tampoco en los tests. Los PDF de prueba se generan con datos inventados y la misma disposición. Los reales se quedan fuera de la carpeta del proyecto.

## 8. Cómo se hace

**Web**

| Archivo | Hace |
|---|---|
| `lib/lab/pdf-text.ts` | Abre el PDF y devuelve las palabras con su posición |
| `lib/lab/rows.ts` | Palabras → filas y secciones |
| `lib/lab/parse.ts` | Filas → resultados y fecha. Marca lo dudoso |
| `lib/lab/catalog.ts` | Las medidas: nombres, unidad, límites y conversiones |
| `lib/lab/match.ts` | Resultados → medidas del perfil, nuevas o repetidas |
| `components/lab-import/*` | El bloque para elegir el PDF y la pantalla de repaso |

Todo lo de `lib/lab` va sin React y con tests. **`parse.ts` no sabe de PDF:** recibe filas. Así se prueba sin archivos, y otro lector encajaría en el mismo sitio.

El lector se sirve desde el propio dominio: las reglas de seguridad de la web (CSP) no cambian.

**API**

| Cambio | Para qué |
|---|---|
| `POST profiles/:id/lab-results` | Crea medidas, registro y evento en una transacción. Exige poder crear registros y opciones |
| Valida todo otra vez | Límites, medidas activas, fecha que no sea futura, máximo de resultados |
| Origen `document` | Para marcar el registro. `source` ya es texto: **sin migración** |
| Límite de medidas propias a 40 | En la API y en la web |
| No avisar de registros de más de 7 días | Punto 6 |

La ruta recibe solo lo marcado, nunca el PDF ni la línea original.

## 9. Tests

- **Lectura:** cada caso de la tabla del punto 3, con filas inventadas. El más importante: que **no** se coja el resultado anterior ni el de orina.
- **PDF inventados**, con la disposición de los reales: uno normal, uno de dos páginas, uno con resultado anterior y uno escaneado.
- **API:** no guarda a medias, no duplica, un lector recibe 403 y un perfil ajeno, 404. Un análisis antiguo no manda aviso y uno de hoy sí.
- **De navegador:** subir, corregir un valor, quitar otro, crear una medida nueva y ver el registro en la tabla.
- **Accesibilidad** de la pantalla de repaso, en claro y oscuro, en móvil y ordenador.

## 10. Orden

1. **Probar la lectura** con uno o dos PDF de verdad, sin pantalla: `npm run analisis -- "ruta.pdf"` en `web-app`. Lo lee en el ordenador y no enseña datos personales. Responde a la pregunta que lo decide todo: ¿basta con la opción A?
2. **Maqueta** del repaso, con varias opciones, y elegir.
3. **Lectura completa:** filas, catálogo, fecha y dudas, con sus tests.
4. **API:** la ruta, el origen, el límite y los avisos antiguos.
5. **Pantalla:** elegir el PDF, repasar y guardar.
6. **Medidas nuevas** desde el repaso, con sus avisos.
7. **Repetidos, errores, textos en los dos idiomas y PRIVACIDAD.md.**

**Se da por hecho cuando:**
- Un PDF tuyo se lee y los valores marcados coinciden **todos** con el papel.
- Lo que no se entiende se ve en «No importado», no desaparece.
- Se puede corregir, quitar y añadir antes de guardar, y sin pulsar «Guardar» no se guarda nada.
- Subirlo dos veces no duplica.
- Al subirlo, en la red no se ve salir el PDF.
- Se puede hacer entero desde el móvil, a 360 px.

## 11. Decidido

1. **El PDF lo lee el propio dispositivo** (A). No sale de él.
2. **Los PDF son descargados**, no escaneados. Falta comprobar que llevan texto (fase 1).
3. **Las medidas nuevas salen sin marcar**, para no llenar el menú y la tabla.

Por defecto, si no se dice otra cosa:

4. **No se guarda el PDF.** Guardarlo es otra función, con más riesgo y espacio.
5. **Se crea el evento «Analítica»**, con una casilla para no hacerlo.
6. **Un PDF cada vez.** Para subir los de varios años, uno detrás de otro.
7. **Solo análisis de sangre.** Orina, cultivos e informes de imagen, no.

## 12. Cómo ha quedado

**Pantalla: opción A, «Por grupos»** ([maqueta](https://claude.ai/artifact/TWPsoRhDY1dcEbAMrSkn8g)). Lo que cambia respecto al plan:

| Plan | Cómo ha quedado |
|---|---|
| En el ordenador, una tabla | La misma lista que en el móvil, con el valor a la derecha |
| Todas las filas iguales | En el móvil, una medida nueva sin marcar enseña solo nombre y valor. Al marcarla salen la línea del PDF, el campo y los avisos. Las dudosas enseñan siempre la línea |
| `<5` y `>1000` salen sin marcar | Van a «No importado»: no son un número que se pueda guardar |
| Catálogo de unas 35 medidas | Unas 55, con 95 códigos LOINC comprobados uno a uno en el buscador oficial (NLM) |

**Unidades:** una medida nueva se crea en la unidad del laboratorio (el magnesio, en mmol/L si viene así). Solo se convierte cuando la medida ya existe en otra, para no mezclar dos unidades en la misma columna.

**Nombres:** una medida creada desde un análisis sale en el idioma de quien la mira, también en el informe y en las notificaciones (`lab-names.ts`). Si se le pone otro nombre, se respeta.

**Límites conocidos:**
- Si le cambias el nombre a una medida creada desde un análisis, el siguiente PDF no la reconoce y sale como nueva. Se compara por el nombre, en castellano, en catalán y con sus variantes.
- Se conocen tres formatos de laboratorio. Con otro distinto puede quedar algo sin leer: lo que se reconoce como prueba y no se entiende sale en «No importado», pero una línea suelta que no parezca una prueba se salta.

**El segundo formato** no trae códigos LOINC. Lo que hizo falta:

| Diferencia | Qué se hace |
|---|---|
| Sin código | Se reconoce por el nombre y la unidad. «Hemoglobina-Sang»: la muestra del final también dice que es una prueba |
| Fecha de extracción en blanco, solo la de recepción | Se pone la de recepción y **se avisa de que lo es**. Las de informe, validación o firma no se usan nunca |
| Fecha con el año en dos cifras (`3/2/26`) o con el mes en letras | Se entienden las dos |
| Varias horas del mismo día | La primera. Si son días distintos, no se elige ninguna |
| Día sin hora | Se deja en blanco y se avisa de que se apuntará a las 00:00 |
| Columnas centradas, con la flecha delante del número | El contenido puede empezar antes que su cabecera |
| Un mínimo ancho (`31.5`) cae en la columna de antes | Si va pegado al guion del rango, es suyo |
| Rayas entre el título del apartado y la tabla | No se toman por el título |
| «Tipus de mostra: Orina» en una línea aparte | Se mira, para no mezclarla con la sangre |
| La misma prueba al final de una página y al principio de la otra | Se guarda una vez. Si los valores no coinciden, sale como dudosa |

**El tercer formato** sí trae códigos, pero:

| Diferencia | Qué se hace |
|---|---|
| La cabecera empieza por «Resultat»: los nombres no tienen título | Lo que queda a su izquierda son los nombres |
| El título del apartado va debajo de la cabecera, centrado | Se reconoce por la letra, más grande que la de la cabecera. El membrete de cada página no cuenta |
| Un nombre largo deja el código solo en la línea de abajo | Se junta con su prueba |
| Solo se ve la fecha del informe | No se rellena, porque puede ser de días después. Se dice cuál es, para orientar |

Para ver por qué algo no se lee: `npm run analisis -- "ruta.pdf" --detalle`. Tapa los datos personales.

**Comprobado:**
- Tests de la web y de la API, y de navegador: subir, corregir, crear una medida, salir sin guardar, y accesibilidad en claro y oscuro, en móvil y ordenador.
- El guardado, contra un Postgres 17 de verdad: si falla a mitad, no queda nada.
