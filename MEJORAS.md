# Mejoras propuestas — Sistema Salud

Revisión de `web-app` (Next.js 16 + next-intl) y de los puntos de `api-app` (NestJS) que le afectan. Ordenadas por prioridad.

---

## 1. Seguridad (prioridad alta)

### 1.3 Token en `localStorage`
El JWT se guarda en `localStorage` (accesible desde cualquier script, vulnerable a XSS). Valorar pasarlo a cookie `httpOnly` + `Secure` + `SameSite`. Esto además permitiría proteger rutas desde el middleware y renderizar en servidor sabiendo si hay sesión.

---

## 3. Rendimiento

### 3.1 Cada gráfica vuelve a pedir todos los datos
Las 5 gráficas hacen `metricApi.getAll()` en su `useEffect` al montarse, aunque `Dashboard` ya tiene las métricas. (Ya resuelto con filtros por defecto: se reutilizan los datos del Dashboard.)
- Mejor aún: adoptar una librería de caché (TanStack Query / SWR) para compartir datos, deduplicar peticiones e invalidar tras crear/editar/borrar.

### 3.3 `useMetricManager` se ejecuta en cada componente
Cada componente que lo usa (formulario, cada gráfica, modales…) repite las peticiones de contextos y ubicaciones. Cargar las opciones una vez (contexto React o caché de TanStack Query).

### 3.4 Todo es cliente
`Dashboard` y casi todo el árbol son `'use client'`. Con la sesión en cookie (1.3) se podría cargar métricas y eventos en el servidor y reducir JavaScript enviado.

---

## 4. Calidad de código y mantenibilidad

### 4.1 Gráficas casi idénticas (≈2.300 líneas)
`PulseChart` y `SpO2Chart` solo difieren en ~30 líneas; `WeightChart`, `CA125Chart` y `BloodPressureChart` comparten la misma estructura (filtros, eje X personalizado, eventos, exportación, tabla). Extraer:
- un componente genérico `MetricChart` configurado por métrica (clave, color, rangos de referencia, unidad);
- `CustomXAxisTick` (repetido en cada fichero) a un fichero compartido;
- un hook `useChartData(filters)` con la carga y el filtrado por mañana/tarde.

### 4.2 Código muerto
- Importaciones duplicadas/obsoletas (p. ej. el comentario `// --- INTERFÍCIES ---` dos veces en `lib/api.ts`, iconos con `// Added` / `// Restored`).

### 4.3 `HealthDataForm.tsx` demasiado grande (680 líneas)
Separar en `MetricForm`, `EventForm` .

### 4.4 Tipado
Hay ~70 usos de `any` / `as any` (p. ej. `range: dateRange as any`, `resolver: zodResolver(metricSchema) as any`, `data: any` en `saveMetric`). Tiparlos con los tipos de `types/metrics.ts` y `schemas.ts`.

### 4.5 Lógica de JWT en el componente
El decodificado manual del JWT en `Dashboard.checkAuth` debería ir a `lib/auth.ts` (o desaparecer si se pasa a cookie). Además `isAdmin` en realidad significa "hay sesión": renombrar a `isAuthenticated` o añadir roles reales.

### 4.6 Textos sin traducir
- `chartConfig` de las gráficas tiene etiquetas en castellano fijas ("Pulsaciones (BPM)").
- Los fallback `t('...') || "..."` no sirven: `t()` nunca devuelve vacío. Asegurarse de que las claves existen en `ca.json` y `es.json` y quitar los fallback.
- `"Error desconegut"` fijo en `lib/api.ts`.
- `toLocaleDateString(undefined, …)` usa el idioma del navegador, no el de la app: usar el `locale` de next-intl.

### 4.7 Idioma de los comentarios
Se mezclan catalán, castellano e inglés. Elegir uno.

### 4.8 `console.error` en producción
14 llamadas a `console.*`. Centralizar en un pequeño logger y mostrar al usuario un toast cuando falla la carga de una gráfica (ahora solo se registra en consola y la gráfica queda vacía sin aviso).

---

## 5. Tests y CI

- `web-app` no tiene ningún test ni script `test`. Prioridad:
  1. Tests unitarios (Vitest) de `lib/health-criteria.ts`, `lib/stats.ts`, `lib/export-utils.ts` y `lib/schemas.ts`.
  2. Tests de componentes para el formulario y los modales de edición (los últimos commits arreglan bugs justo ahí).
  3. Un test E2E (Playwright) del flujo login → crear registro → ver en tabla/gráfica.
- Añadir GitHub Actions con `lint`, `tsc --noEmit`, tests y `build` en cada PR para `web-app` y `api-app`.

---

## 6. Experiencia de usuario y accesibilidad

- **Criterios clínicos fijos**: los umbrales de `health-criteria.ts` (140/90, SpO₂ 93/95…) están en código. Permitir configurarlos por paciente, ya que pueden variar con el tratamiento; y no hay criterio para peso ni CA125.
- **Accesibilidad de gráficas**: los colores de estado (normal/aviso/alerta) deberían acompañarse de icono o texto, no solo color. Revisar contraste en modo oscuro y que los botones de icono tengan `aria-label`.
- **Login**: los campos deberían tener `autocomplete="username"` / `"current-password"` y `<label>` visibles o `aria-label`.
- **Estado vacío y de error** en las gráficas cuando un filtro no devuelve datos.
- **PWA**: hay `manifest.ts` e `install-prompt`, pero no service worker ni modo offline; valorar guardar registros sin conexión y sincronizar después.

---

## Orden sugerido

1. ~~1.2, 2.1, 2.2, 2.4, 3.2~~ ✅ hecho.
2. 4.1 + 3.1 juntos (refactor de gráficas con TanStack Query).
3. Tests y CI (5).
4. 1.3 (cookies) + 3.4 (server components).
5. Resto de UX y limpieza.
