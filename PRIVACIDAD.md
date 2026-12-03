# Privacidad y protección de datos

> Esto es un resumen práctico, no asesoramiento jurídico. Ante cualquier duda sobre un caso concreto, consulta a un profesional o a la Agencia Española de Protección de Datos (AEPD) o, en Cataluña, a la Autoritat Catalana de Protecció de Dades (APDCAT).

## Qué normas aplican

- **RGPD** (Reglamento (UE) 2016/679) y, en España, la **LOPDGDD** (Ley Orgánica 3/2018).
- Los datos de salud son una **categoría especial** (art. 9 RGPD): en general está prohibido tratarlos salvo excepciones, y exigen más protección.

## Uso actual: personal o familiar

Vital.ai se usa para los datos de salud propios o de un familiar, sin ofrecerla a terceros ni cobrar. Ese uso entra en la **exclusión doméstica** del RGPD (art. 2.2.c): el RGPD no se aplica a las actividades "exclusivamente personales o domésticas".

La exclusión tiene una condición importante: **los datos no pueden estar al alcance de cualquiera**. El Tribunal de Justicia de la UE (asunto *Lindqvist*, C-101/01) dejó claro que publicar datos en internet, accesibles a un número indeterminado de personas, ya no es una actividad doméstica. Por eso los datos dejaron de ser visibles sin sesión.

Si los datos son de un **familiar**, conviene que esa persona sepa que se registran y esté de acuerdo.

## Medidas aplicadas

Aunque el RGPD no se aplique por la exclusión doméstica, la app sigue las medidas que pediría para datos de salud (art. 32: seguridad adecuada al riesgo):

| Medida | Cómo |
|---|---|
| Acceso solo con sesión | Sin sesión, la web solo muestra el login y la API rechaza cualquier lectura (401). |
| Datos en la UE | Base de datos en Frankfurt (Supabase `eu-central-1`) y funciones de Vercel en Frankfurt (`fra1`). |
| Cifrado en tránsito | Todo por HTTPS, con HSTS. |
| Cifrado en reposo | Supabase cifra la base de datos y las copias. |
| Sesión protegida | Token en cookie `httpOnly` (el navegador no puede leerlo), renovación automática y límite de intentos de login. Cerrar sesión anula el token en todos los dispositivos. |
| Contraseña | Guardada con bcrypt, nunca en claro. |
| Mínimo en el dispositivo | Al cerrar sesión se borran las páginas guardadas y los registros pendientes. Si la sesión caduca sola, las páginas se borran al llegar al login (con conexión) y los pendientes se conservan para enviarlos. Sin conexión, la última página guardada sigue disponible. |
| Registros sin datos de salud | Los logs de errores no incluyen el contenido de las peticiones. |
| Sin terceros | Sin servicios externos de analítica ni de errores. |
| No indexable | `robots.txt` y etiqueta `noindex`: los buscadores no la indexan. |
| Copias de seguridad | `npm run backup` (ver README). Guardarlas en un lugar seguro. |
| Notificaciones | El texto viaja cifrado de extremo a extremo hasta el dispositivo (Web Push). |

## Si algún día la app se ofrece a otras personas

Entonces el RGPD se aplica entero, y haría falta, como mínimo:

1. **Base legal**: consentimiento **explícito** de cada usuario para sus datos de salud (art. 9.2.a), que pueda retirar.
2. **Información**: política de privacidad clara (quién es el responsable, para qué, cuánto tiempo, derechos).
3. **Derechos**: poder ver, corregir, exportar (ya existe el JSON) y **borrar** todos los datos de cada usuario.
4. **Encargados del tratamiento**: firmar el acuerdo de tratamiento de datos (DPA) de Vercel y Supabase.
5. **Registro de actividades de tratamiento** (art. 30).
6. **Evaluación de impacto** (EIPD, art. 35): obligatoria en la práctica para datos de salud a cierta escala.
7. **Brechas de seguridad**: procedimiento para notificar a la AEPD en 72 horas (art. 33).
8. **Separar los datos por usuario** en la base de datos (ahora hay un solo conjunto de datos).
9. Si se presenta como herramienta que ayuda a diagnosticar o tratar, podría ser un **producto sanitario** (Reglamento (UE) 2017/745), con requisitos propios.
