# Mejoras — décima revisión: informe para el médico

Ahora los datos solo se pueden descargar en CSV, XML y JSON. Sirven como copia, pero no se pueden enseñar en una consulta. La idea es un **informe en PDF de un periodo**, claro y de pocas páginas, para llevarlo impreso o enviarlo al médico desde el móvil.

---

## 1. Qué incluye el informe

**Cabecera**
- «Informe de salud», el periodo (p. ej. «1 sep 2026 – 8 dic 2026») y la fecha en que se genera.
- Sin datos personales que no estén ya en la app. El nombre es opcional (ver punto 4).

**Resumen por métrica**, en una tabla con una fila por métrica: tensión, pulso, SpO2, CA125 y peso.

| Métrica | Último | Media | Mín. | Máx. | Mediciones | Fuera de rango |
|---|---|---|---|---|---|---|

- Los valores fuera de rango se marcan con el mismo icono de aviso o alerta de la app, no solo con color, para que se entiendan en blanco y negro.
- Al pie, los umbrales usados («Aviso si la sistólica pasa de 140»…), para que el médico sepa con qué criterio se ha marcado.

**Gráficas**, una por cada métrica que tenga datos en el periodo:
- Las mismas que en la app (puntos, línea de tendencia, límites y eventos), pero sin botones y a ancho de página.
- Debajo de cada una, una línea con la evolución, p. ej. «Peso: de 68,2 kg a 65,4 kg (−4,1 %)».

**Eventos del periodo**: lista con fecha, tipo y nota (quimioterapia, visitas, hospitalizaciones…).

**Mediciones fuera de rango**: tabla con fecha, valores y notas. Es lo que más le interesa al médico, así que va entera.

**Anexo opcional**: todas las mediciones del periodo en tabla. Desactivado por defecto, porque puede ocupar muchas páginas.

## 2. Cómo se pide

- Un botón **«Informe»** junto a CSV · XML · JSON, en Registros.
- Abre un diálogo con:
  - **Periodo**: último mes, 3 meses (por defecto), 6 meses, último año o fechas a elegir.
  - **Qué incluir**: casillas para cada métrica, Eventos y Todas las mediciones.
  - Botón **Generar PDF**.
- En el móvil, el PDF se abre con el menú de compartir del sistema, para mandarlo por WhatsApp o correo o guardarlo.
- El informe sale en el idioma de la app (castellano o catalán).

## 3. Cómo se genera (propuesta)

**Opción recomendada: una página de informe preparada para imprimir.**
- Una página `/[locale]/informe?desde=…&hasta=…` que dibuja el informe con los mismos componentes de la app y estilos de impresión (A4, márgenes, saltos de página que no corten una gráfica ni una tabla).
- Se usa «Imprimir → Guardar como PDF» del navegador, que funciona en ordenador y en Android.
- Las gráficas son SVG, así que salen nítidas a cualquier tamaño.
- No añade librerías, y lo que se dibuja es exactamente lo mismo que en la app.

**Alternativa: generar el archivo PDF directamente** con una librería (p. ej. `@react-pdf/renderer`).
- Da un botón «Descargar» directo, sin pasar por la ventana de imprimir.
- Pero añade unos 500 KB que solo se cargarían al generar el informe, y obliga a redibujar las gráficas en otro formato, que acabaría siendo distinto al de la app.

En los dos casos **el informe se genera en el dispositivo**: los datos no se envían a ningún servicio nuevo.

## 4. Decisiones

- Página para imprimir (no PDF directo), sin nombre en la cabecera y sin anexo con todas las mediciones.

**Hecho:** botón «Informe» junto a CSV · XML · JSON en Registros, con un diálogo para elegir el periodo (último mes, 3 meses, 6 meses, último año o fechas) y las secciones. Abre `/[locale]/informe`, que se ve siempre en claro y se imprime en A4: resumen con umbrales, una gráfica por medida con su evolución, eventos y mediciones fuera de rango. En castellano y catalán.

**Después:** dos tipos de informe. **Sencillo** (una página, para una visita rápida): resumen, eventos y las 6 alertas más recientes. **Completo**: además las gráficas y todas las mediciones fuera de rango. Sin la lista de umbrales. Peso y CA125, sin media: último, mínimo y máximo.

## 5. Pruebas

- Tests unitarios del resumen: medias, mínimos y máximos, recuento de valores fuera de rango, periodos sin datos y métricas sin mediciones.
- Un test e2e que abre el informe y comprueba que aparecen las secciones.
- Capturas del PDF con 6 meses y con 3 años de datos (mock-rico y mock-grande), en A4, para revisar los saltos de página.
