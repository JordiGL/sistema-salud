# Mejoras propuestas — Sistema Salud

Revisión de `web-app` (Next.js 16 + next-intl) y de los puntos de `api-app` (NestJS) que le afectan. Ordenadas por prioridad.

---

## 1. Seguridad (prioridad alta)

- ✅ Token en cookie `httpOnly` (1.3): la web hace de intermediario con la API (`/api/backend`).
- ✅ La API devuelve 404 (y no 500) al editar o borrar un registro que no existe.

---

## 3. Rendimiento

- ✅ Contextos y lugares como constantes (antes, una petición simulada de 100 ms en cada componente).
- ✅ Métricas, eventos y sesión se cargan en el servidor; la página llega completa.

### 3.4 Todo es cliente
El árbol del Dashboard sigue siendo `'use client'`. Se podría separar en partes de servidor (cabecera, tabla de solo lectura) y de cliente (formularios, gráficas) para enviar menos JavaScript.

---

## 4. Calidad de código y mantenibilidad

- ✅ Lint a 0 errores en web y API, sin `any`; el lint ya bloquea la CI.

### 4.3 Formulario de entrada
- ✅ `HealthDataForm` (680 líneas) dividido en `MetricEntryForm`, `EventEntryForm`, `HoldToClearButton` y `SaveButton`.
- ✅ Crear y editar eventos ofrecen los mismos 8 tipos (`EVENT_TYPES` en `lib/options.ts`).

### 4.6 Textos sin traducir
- ✅ Textos fijos y fallback eliminados; las fechas de la interfaz usan el idioma de la app.
- ✅ La fecha de los CSV/XML exportados usa el idioma de la app.

### 4.7 Idioma de los comentarios
- ✅ Comentarios unificados en castellano.

### 4.8 Errores visibles
- ✅ Si falla la carga de datos o de una gráfica, se avisa al usuario con un mensaje.

---

## 5. Tests y CI

- ✅ Hecho: Vitest en `web-app` (tests de `lib/`), test de `AuthService` en la API y GitHub Actions (`.github/workflows/ci.yml`) con tipos, tests, build y reglas de arquitectura.
- ✅ Tests de componentes (Testing Library): formularios de registro y evento, pantalla de umbrales, indicadores de estado y botón de limpiar.
- ✅ Tests E2E (Playwright) contra una API simulada (`e2e/mock-api.mjs`): invitado, login correcto e incorrecto, añadir un registro y pantalla de umbrales. Se ejecutan en la CI.

---

## 6. Experiencia de usuario y accesibilidad

- ✅ Umbrales clínicos configurables desde la pantalla "Umbrales" (guardados en la tabla `Setting`), con reglas para peso (pérdida en un periodo) y CA125 (valor y subida), y líneas de referencia en las gráficas.
- ✅ Los valores en aviso o alerta llevan icono y texto para lectores de pantalla, no solo color (`StatusValue`).
- ✅ Login con `autocomplete` y `aria-label`; botones de icono (editar, borrar, guardar, limpiar, pestañas) con texto accesible.
- ✅ Estado vacío y aviso de error en las gráficas.
- ✅ Modo sin conexión: service worker (`public/sw.js`) que guarda la última versión de la página, y cola de registros/eventos que se envían al volver la red (`lib/offline-queue.ts`).

---

## Orden sugerido

1. ~~1.2, 2.1, 2.2, 2.4, 3.2~~ ✅ hecho.
2. ~~4.1 + 3.1~~ ✅ hecho (gráficas unificadas en `MetricChart`; TanStack Query queda pendiente junto con 3.3).
3. ~~Tests y CI (5)~~ ✅ hecho.
4. ~~1.3 (cookies)~~ ✅ hecho. Pendiente 3.4 (server components).
5. Resto de UX y limpieza.
