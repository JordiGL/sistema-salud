# Mejoras — vigésimo tercera revisión: medidas que añade el usuario

> **Reemplazada por MEJORAS-25** (18 dic 2026), que añade medidas de serie con Bluetooth y avisos. Se conserva como antecedente.

Objetivo: que se puedan guardar datos nuevos (glucosa, temperatura, colesterol…) sin tocar el código, creándolos desde la web.

**Punto de partida (dic 2026):** Vitalai lleva cinco medidas fijas: tensión, pulso, oxígeno, CA-125 y peso. Cada una es una columna de `health_metrics` y aparece, escrita a mano, en unos 30 archivos: formulario, historial, gráficas, menú, umbrales, informe, exportación, cola sin conexión, avisos, traducciones… Añadir una sexta medida es una migración y un cambio en todos esos sitios.

**La idea:** las cinco de ahora se quedan como están, porque tienen lógica propia: la tensión son dos números, el pulso lo leen la banda y la base, el peso lleva el sitio donde se pesa y algunas tienen avisos al móvil. Al lado, cada perfil puede crear **medidas propias**, con un solo comportamiento genérico que vale para todas.

---

## 1. Qué es una medida propia

La crea el propietario o un editor del perfil, en Ajustes → Medidas, donde ya se activan y desactivan las cinco de ahora:

| Campo | Ejemplo | Para qué |
|---|---|---|
| Nombre | Glucosa | Lo que se ve en el menú, el formulario y el historial |
| Unidad | mg/dL | Detrás de cada valor y en la gráfica |
| Decimales | 0 | Cómo se escribe y se muestra |
| Mínimo y máximo posibles | 20 – 600 | Rechaza errores de tecleo (un 1100 en vez de 110) |
| Rango normal (opcional) | 70 – 140 | Colorea los valores fuera de rango, como los umbrales de ahora |

- **Solo números.** Cubre casi todo lo que se mide en casa. Texto libre ya existe: las notas del registro.
- **Sugerencias:** al crear una se pueden elegir de una lista (glucosa, temperatura, colesterol, frecuencia respiratoria…) con la unidad y los rangos ya puestos. Así no hace falta saberlos, pero se pueden cambiar.
- **Idioma:** el nombre se ve tal como se escribió, sin traducir. Las sugerencias sí salen en catalán o en castellano según el idioma de cada uno.
- **Límite:** 20 por perfil, para que el formulario no se haga eterno.

## 2. Qué hace sola, sin código nuevo

Todo lo que hoy se hace a mano para cada medida, hecho una vez de forma genérica:

- **Formulario:** un campo numérico con su unidad, junto a los de siempre.
- **Historial:** una columna más, con su filtro.
- **Menú y gráfica:** una pantalla con una gráfica de línea. Solo aparece si hay registros, como ahora.
- **Colores:** verde o rojo según el rango normal, si se ha puesto.
- **Informe y exportación (PDF y CSV):** su sección y su columna.
- **Sin conexión:** entra en la cola como el resto.

**Qué no hace (por ahora):**
- Leerla con Bluetooth o con la base. Eso depende de cada aparato y sigue siendo código.
- Avisos al móvil. Se podría añadir más adelante con el mismo rango normal.
- Medidas con dos valores, como la tensión.

## 3. Editar y quitar

- **Cambiar el nombre, la unidad o los rangos:** se puede, y los registros antiguos se quedan. Cambiar la unidad no convierte los valores (de mg/dL a mmol/L, por ejemplo); se avisará de eso al cambiarla.
- **Quitar una medida:** se archiva, no se borra. Desaparece del formulario y del menú, pero los registros que tienen valor se siguen viendo en el historial. Igual que hoy al desactivar una medida fija.
- **Borrarla de verdad**, con sus valores: un paso aparte, con confirmación (MODALES.md).

## 4. Cómo se guarda

- **Las definiciones**, en una tabla nueva `custom_measures`: perfil, nombre, unidad, decimales, mínimo, máximo, rango normal, orden y si está archivada.
- **Los valores**, en una columna JSON nueva de `health_metrics`, `custom`: `{ "<id de la medida>": 104 }`. Cada registro sigue siendo una fila.
  - **Por qué JSON y no otra tabla de valores:** se lee y se escribe con el registro, sin cruces. La copia de seguridad, la restauración y la cola sin conexión ya mueven el registro entero.
  - **Contra:** la base de datos no comprueba que el id exista. Lo comprueba la API al guardar, contra las medidas del perfil, igual que hoy comprueba las medidas activadas.
- **Migración:** una sola, `custom_measures` y `health_metrics.custom`. No toca los datos que hay.
- **Permisos:** como el resto de ajustes del perfil. Todos ven las medidas; solo el propietario y los editores las crean y cambian.

## 5. Fases

1. **API:** tabla y columna, crear, editar y archivar medidas, y guardar y validar valores. Con tests.
2. **Web, lo básico:** Ajustes → Medidas, campo en el formulario y columna en el historial.
3. **Web, el resto:** gráfica y menú, colores, informe, exportación y cola sin conexión.
4. **Sugerencias:** la lista de medidas habituales con sus rangos.
5. **Más adelante, si hace falta:** avisos al móvil fuera de rango.

Cada fase se puede usar sola: tras la 2 ya se pueden apuntar valores y verlos en el historial.

## 6. Por decidir

1. **¿Pasar también las cinco fijas al sistema nuevo?** Recomiendo que no. Perderían su lógica propia (dos valores, Bluetooth, avisos) o habría que mantener excepciones dentro del sistema genérico. Pueden convivir.
2. **¿JSON o tabla de valores?** Recomiendo JSON (punto 4). Una tabla aparte solo compensa si un día se quieren consultas pesadas sobre una medida concreta.
3. **¿Solo números?** Recomiendo que sí para empezar. «Sí/no» (por ejemplo, «Se ha tomado la medicación») sería el siguiente tipo, si se echa en falta.
