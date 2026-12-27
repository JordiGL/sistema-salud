# Mejoras — trigésima segunda revisión: plantillas de informe

Objetivo: que cada uno cree plantillas de informe juntando las medidas que quiera (constantes, composición y análisis), y las elija al generar el informe, sin marcarlas una a una cada vez. Ejemplo: «Anemia», con todo lo que ayuda a tener una primera visión.

**Estado (27 dic 2026):** fase 1 hecha. Faltan la 2 y la 3.

---

## 1. Qué hay ahora y qué falta

La ventana «Informe» ya deja elegir el tipo, el periodo, las medidas y si salen los eventos.

| Falta | Por qué importa |
|---|---|
| Guardar la selección | Hay que marcar todo cada vez |
| El último valor si es anterior al periodo | Los análisis se hacen cada varios meses: con «3 meses», una ferritina de hace cuatro no sale |
| Decir qué medidas no tienen datos | Ahora se omiten sin avisar. En una primera visión, saber que falta la B12 es información |
| Contar los valores de 0 | `summarize` los descarta, y en un análisis un 0 es un resultado válido (eritroblastos, por ejemplo) |

## 2. Qué se guarda

Una plantilla es una receta, no una copia: el informe sale con los datos del día en que se genera.

En la web se llama **«plantilla»**: en una app de salud, «receta» se entiende como la del médico.

| Dato | Ejemplo |
|---|---|
| Nombre | Anemia |
| Medidas | hemoglobina, VCM, ferritina, B12, pulso… |

Nada más: el tipo de informe, el periodo y los eventos se eligen en la ventana, como ahora.

- Es **del perfil**, como las medidas propias: la ven todos sus miembros.
- La crean, cambian y borran el propietario y los editores. Un lector solo la usa.
- Borrarla no toca ningún registro.
- Máximo, 20 por perfil.

**Medidas que aún no se llevan.** También se podrán elegir las pruebas que la web ya reconoce en un análisis. Así «Anemia» puede pedir la ferritina antes de tenerla, y se rellena sola al subir el análisis que la traiga.

## 3. Cómo se usa

Las plantillas se crean en **Ajustes**. El informe se genera **donde ahora**: con el botón «Informe» de Registros.

### Ajustes → «Informe»

Una pestaña nueva, junto a las demás:

```
Plantillas                             [ + Nueva plantilla ]
┌─────────────────────────────────────────────────────────┐
│ Anemia                                          ✎   🗑  │
│ 20 medidas · Constantes, Análisis                       │
├─────────────────────────────────────────────────────────┤
│ Revisión del corazón                            ✎   🗑  │
│ 3 medidas · Constantes                                  │
└─────────────────────────────────────────────────────────┘
```

«Nueva plantilla» y el lápiz abren el formulario en la misma pestaña, con sitio para todo:

```
Nombre    [ Anemia                    ]

Medidas                                    [ Buscar… ]
  Constantes    ☑ Tensión      ☑ Pulso       ☑ Oxígeno
  Composición   ☐ Peso         ☐ Grasa corporal
  Análisis      ☑ Hemoglobina  ☑ Ferritina   ☑ B12  …

                                [ Cancelar ] [ Guardar ]
```

- Los **tres grupos del menú**, con los mismos nombres. Dentro de «Análisis», las pruebas van por apartados: hemograma, hierro y vitaminas, bioquímica, y hormonas y marcadores.
- Cada grupo se pliega, y se marca o se quita entero con un botón.
- Salen también las medidas propias del perfil.
- Si se sale sin guardar, avisa, como en Umbrales.
- Borrar pide confirmación.
- La pestaña solo la ven el propietario y los editores, y solo con el módulo del informe activo.

### Registros → botón «Informe»

La misma ventana de ahora, con un selector dentro de «Qué incluir», porque es lo único que cambia:

```
Tipo · Periodo                      (como ahora)

Qué incluir   17 de 30
Plantilla  [ Anemia               ▾ ]
             Ninguna
             Anemia
             Revisión del corazón
☑ Tensión   ☑ Pulso   ☐ Peso …

Eventos                             (como ahora)

                          [ Cancelar ] [ Generar ]
```

- **Elegir una plantilla marca sus medidas** y quita las demás. No toca el tipo, el periodo ni los eventos.
- Se puede **cambiar algo solo para esa vez**: la plantilla no se modifica.
- **«Ninguna»** marca todas, como ahora. Si aún no hay plantillas, el selector no sale.
- Si la plantilla pide pruebas que el perfil no lleva, la ventana las nombra: saldrán en «Sin datos».

Es un `Select` y no una lista de botones: puede haber hasta 20 y la ventana ya es larga (SELECTORES.md).

## 4. Cómo sale el informe

El mismo de ahora, para imprimir o guardar en PDF, con estos cambios si se ha elegido una plantilla:

- **Título:** el nombre de la plantilla.
- **Resumen por apartados:** hemograma, bioquímica, hierro y vitaminas, constantes…
- **Columnas pensadas para análisis:** último valor con su fecha, el anterior, el cambio y el rango de aviso.
- **Valor anterior al periodo:** sale con su fecha y marcado como tal.
- **«Sin datos»:** al final, la lista de lo que se pidió y no está.

**No interpreta nada.** No dice si hay anemia ni lo sugiere: solo reúne los datos y marca lo que está fuera del rango de cada medida, como hasta ahora. Al pie: «Reúne datos apuntados. No es un diagnóstico: coméntalo con tu médico».

El rango es el del laboratorio si la medida se creó al subir un análisis. Una medida creada a mano sin avisos sale sin rango y sin marcar.

## 5. Un ejemplo de partida: «Anemia»

Un ejemplo para no empezar de cero; las plantillas las crea cada uno. En Ajustes → «Informe», «Empezar con un ejemplo» abre el formulario relleno, y se puede cambiar todo antes de guardarlo.

| Apartado | Medidas |
|---|---|
| Hemograma | hemoglobina, hematocrito, hematíes, VCM, HCM, RDW |
| Hierro y vitaminas | hierro, ferritina, transferrina, saturación de transferrina, B12, ácido fólico |
| Posibles causas | filtrado glomerular, proteína C reactiva, LDH, bilirrubina total, TSH |
| Cómo lo nota el cuerpo | pulso, oxígeno, tensión |

- Todas las pruebas se reconocen ya en un análisis. Faltan los **reticulocitos**, que ayudan a distinguir la causa: se añaden al catálogo con sus códigos LOINC, comprobados en la fuente oficial.
- La lista es orientativa. **Conviene que la vea un médico antes de publicarla.**
- Otras (riñón, hígado, tiroides, azúcar) serían solo otra lista en el mismo archivo. No entran en este plan.

## 6. Por dentro

**API**
- Se guardan en `Setting`, con la clave `report_templates`: **sin migración**, y entran solos en las copias de seguridad.
- Un objeto por `id`, para que dos cambios a la vez no se pisen: añadir y cambiar usan `mergeValue`, que ya existe. Borrar necesita una orden nueva igual de segura.
- `GET`, `POST`, `PUT` y `DELETE` en `/profiles/:id/settings/reports`, con el módulo `report` activo.
- Permisos: un sujeto nuevo, `ReportTemplate`, en `abilities.ts`, copiado a la web con `npm run sync:permissions`.
- Se valida todo al guardar, y al leer se descarta lo que no encaje, como en `custom-options.ts`.

**Web**
- `lib/report-templates.ts`: tipos, plantillas y paso de receta a informe. Una prueba de análisis se guarda como `lab:ferritin` y se busca entre las medidas del perfil con `testNames`, como al subir un PDF.
- `components/settings/ReportsSettings.tsx`: la pestaña, con la lista y el formulario.
- `ReportDialog.tsx`: el selector, que marca las medidas que ya hay en la ventana.
- La pestaña entra en `section.ts` (`?seccion=ajustes&pestana=informe`). Con ella son ocho: los nombres salen solo si caben todos; si no, los iconos.
- Dirección: la de ahora, más `plantilla=<id>` para el título. El nombre no va en ella, porque puede decir algo de la salud.
- Si una medida se archiva o se deja de llevar, la plantilla sigue valiendo y esa sale en «Sin datos».
- El catálogo de análisis se carga solo al abrir el formulario, para no hacer más pesada la pantalla principal.
- Textos en castellano y catalán.

**Documentos:** `README.md`, `ESTADO.md` y una línea en `PRIVACIDAD.md` (el nombre de una plantilla también es un dato de salud).

## 7. Fases

| Fase | Qué se puede hacer al acabarla | Pruebas |
|---|---|---|
| 1. Crear y usar | La pestaña «Informe» de Ajustes (crear, cambiar y borrar plantillas) y el selector en la ventana, con las medidas que ya se llevan | API: validación, permisos por rol, módulo, límite y dos cambios a la vez. Web: el formulario, un recorrido completo y accesibilidad |
| 2. Primera visión | El informe del punto 4: apartados, valor anterior al periodo, «Sin datos» y los ceros | Cálculos con datos inventados, impresión y accesibilidad |
| 3. Ejemplo «Anemia» | Empezar desde el ejemplo y pedir pruebas que aún no se llevan; reticulocitos | Que cada prueba exista en el catálogo y se rellene al subir un análisis inventado |

Cada fase se puede publicar sola. La 1 y la 2 cambian lo que ya existe, así que el informe general debe salir igual que ahora, salvo los ceros.

## 8. Fuera de este plan

- Que la web interprete los datos o dé un diagnóstico.
- Enviar informes por correo o programarlos.
- Compartir una entre perfiles (se puede añadir después con «Copiar a otro perfil»).
