import type { Instrumentation } from 'next';

/**
 * Errores del servidor de Next.js (páginas, rutas de la API intermedia): una línea JSON
 * en los logs de Vercel. Solo la ruta, sin la query ni el cuerpo (podrían llevar datos de salud).
 */
export const onRequestError: Instrumentation.onRequestError = (error, request, context) => {
  const err = error instanceof Error ? error : new Error(String(error));
  console.error(
    JSON.stringify({
      level: 'error',
      source: 'web',
      time: new Date().toISOString(),
      method: request.method,
      path: request.path.split('?')[0],
      route: context.routePath,
      routeType: context.routeType,
      error: err.name,
      message: err.message,
      digest: (error as { digest?: string }).digest,
    }),
  );
};
