# Mejoras — tercera revisión

Revisión del código (web y API) y de la web en funcionamiento, con capturas en móvil (390 px) y escritorio (1366 px) contra la API simulada de los E2E. MEJORAS.md y MEJORAS-2.md están completas.

---

## 1. Privacidad (prioridad alta)

### 1.1 Los datos de salud son públicos ✅
> Hecho: ahora solo se ven con sesión (opción A), las funciones de Vercel están en Frankfurt y hay `noindex`. Ver [PRIVACIDAD.md](PRIVACIDAD.md).


`GET /metrics` y `GET /metrics/events` no piden sesión, y la web los muestra en modo invitado: **cualquiera que conozca la dirección ve todo el historial de salud**. Si el modo invitado es para que lo vea alguien de confianza, hay formas más seguras:
- **Opción A**: exigir sesión también para leer, y quitar el modo invitado.
- **Opción B**: un rol de "solo lectura" (otro usuario o un PIN) para familiares o el médico.
- **Opción C**: enlaces para compartir, con caducidad y que se puedan revocar.

Decidir antes de nada; afecta a la API, a la web y al service worker (que guarda páginas con datos).

### 1.2 Dependencias sin uso ✅
- Web: `next-themes` (el tema usa un proveedor propio).
- API: `passport-jwt` y `@types/passport-jwt` (la autenticación usa `@nestjs/jwt` directamente).

Quitarlas reduce lo que hay que mantener y vigilar con Dependabot.

---

## 2. Móvil

### 2.1 Cabecera del historial cortada ✅
En 390 px, la fila de contador + CSV/XML/JSON + vista tabla/tarjetas no cabe: el selector de vista queda cortado por la derecha. Agrupar la exportación en un menú ("Exportar ▾") o pasar los botones a una segunda línea.

### 2.2 Tabla del historial en móvil ✅
La tabla obliga a desplazarse en horizontal ("Desliza para ver más") y solo se ven 3-4 columnas. En móvil, empezar con la vista de **tarjetas** (y recordar la elección del usuario).

### 2.3 Umbrales en móvil ✅
La tabla de umbrales (5 medidas × 4 límites) también se desplaza en horizontal y las columnas de alerta quedan fuera. En móvil, mostrar una tarjeta por medida con sus cuatro campos.

### 2.4 Pestañas de Ajustes ✅
"Apariencia" queda cortada en 390 px. Permitir desplazar las pestañas o mostrar solo iconos en pantallas estrechas.

### 2.5 Avisos (toasts) encima de la cabecera ✅
El aviso "Sesión iniciada correctamente" tapa el título y el botón del menú durante unos segundos. En móvil, mostrarlos abajo.

---

## 3. Experiencia de usuario

### 3.1 Pantalla de login ✅
- No hay forma de volver a la app (modo invitado) ni de cambiar el idioma desde el login.
- El campo dice "Nombre de usuario", pero lo que se pide es el **correo**: cambiar la etiqueta y usar `type="email"` (teclado adecuado en el móvil).

### 3.2 Contador del historial ✅
El número junto al título es el total de registros aunque haya filtros activos. Mostrar "12 de 291" cuando se filtra.

### 3.3 Formulario de nuevo registro plegado ✅
Plegado, el formulario solo muestra dos iconos (medición / evento) sin texto: no se entiende que ahí se añade un registro. Añadir un texto ("Nuevo registro") o un botón "+" claro.

### 3.4 Recordatorios ✅
Quedó fuera de las notificaciones: un aviso a una hora configurable si ese día no hay registro de tensión (u otra medida). Usaría el cron de Vercel y las mismas suscripciones push.

### 3.5 Gráficas en modo oscuro ✅
Los ejes y la cuadrícula usan colores fijos (`#94a3b8`, `#6b7280`) en lugar de las variables del tema; en modo oscuro tienen poco contraste.

---

## 4. Calidad de código

### 4.1 Tests de la API ✅
Solo tienen tests los servicios de login, umbrales y notificaciones. Faltan los de:
- `HealthService` (validación de la tensión, fechas de los registros sin conexión, aviso de notificaciones).
- `AuthGuard` y `LoginRateLimitGuard` (seguridad).
- Un test de extremo a extremo de la API (supertest ya está instalado) que arranque la app y pruebe login, crear, editar y borrar con una base de datos de prueba.

### 4.2 Formulario de edición duplicado ✅
`EditMetricModal.tsx` (332 líneas) repite los campos de `MetricEntryForm.tsx`. Extraer los campos a un componente compartido para que nuevo y editar no se desincronicen.

### 4.3 Nombres que confunden ✅
- `SupabaseRepository` es en realidad el repositorio de mediciones y eventos con Prisma: renombrarlo a `HealthRepository`.
- `AuthGuard` vive en `health/common/guards` pero lo usan todos los módulos: moverlo a `auth/`.

### 4.4 Lógica duplicada entre web y API (descartado a propósito)
El cálculo de estados (`thresholds.ts` / `metric-status.ts`), los umbrales por defecto y las listas de opciones están copiados en los dos proyectos; un test comprueba que coinciden. Un paquete compartido (`packages/shared` con workspaces de npm) quitaría la copia, a cambio de complicar un poco el despliegue en Vercel.

**Decisión: no se hace.** Son unas 300 líneas (umbrales por defecto, cálculo de estados y listas de opciones) que casi no cambian: solo se tocan si cambian los criterios médicos. El test `shared-with-api.test.ts` importa los archivos de la API y comprueba que las claves, los umbrales y el resultado de `computeStatuses` coinciden, así que la CI falla si una copia se desincroniza. Un monorepo obligaría a tocar la CI y los dos `vercel.json` (cada proyecto se despliega por separado y la web no ve código fuera de su carpeta), con riesgo de romper producción. Pedir los umbrales a la API quitaría solo unas 50 líneas y añadiría una dependencia de red en el arranque.

---

## 5. Rendimiento

### 5.1 Todos los registros en cada carga ✅
La página pide **todas** las mediciones en cada visita (ahora ~290; con los años, miles) y las gráficas las dibujan todas. Para entonces: que la API devuelva por defecto el último año y la gráfica "Todo" pida datos resumidos (media diaria o semanal).

**Hecho:** con más de 365 registros, la gráfica dibuja una media por semana (lunes a domingo, hora de Madrid); el cuadro de cada punto indica la semana y cuántos registros la forman, y un aviso explica cómo verlos uno a uno (filtrar por fechas). Estadísticas, tabla y exportaciones siguen usando todos los registros.
**No hecho (a propósito):** limitar la API al último año. El estado del peso y del CA125 se calcula con los registros anteriores, y la copia JSON y las exportaciones tienen que llevarlo todo; hoy los datos completos pesan unas decenas de KB. Revisarlo si algún día son decenas de miles.

### 5.2 Límite de intentos de login por instancia ✅
El límite de intentos vive en memoria: en Vercel cada instancia lleva su cuenta y se reinicia al escalar. Para un límite exacto haría falta guardarlo en la base de datos (tabla de intentos) o en un almacén como Upstash Redis.

**Hecho:** tabla `login_attempts` (migración `20261202100000_add_login_attempts`): 10 intentos por minuto y por IP, contados entre todas las instancias. Si la base de datos falla o la migración aún no está aplicada, cuenta en memoria como antes (el login nunca se bloquea por esto). El límite propio de la web (5 por IP) sigue en memoria.

---

## Orden sugerido

1. **1.1** decidir qué se hace con el acceso público a los datos.
2. **1.2** quitar dependencias sin uso (rápido).
3. **2.x** arreglos de móvil, empezando por **2.1** y **2.2**.
4. **3.1** login, **3.2** contador, **3.3** formulario plegado.
5. **4.1** tests de la API, **4.2** formulario compartido, **4.3** nombres.
6. **3.4** recordatorios, **3.5** gráficas en oscuro.
7. **5.x** cuando el número de registros lo pida; **4.4** si las copias empiezan a dar problemas.
