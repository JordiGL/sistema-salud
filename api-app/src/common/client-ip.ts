import type { Request } from 'express';

/**
 * La IP de quien llama. En Vercel `request.ip` es la de su propio intermediario, la misma para
 * todos: la de verdad va en `X-Forwarded-For`, que Vercel escribe y nadie de fuera puede cambiar.
 * Fuera de Vercel esa cabecera la puede inventar cualquiera, así que no se mira.
 */
export function clientIp(request: Request): string {
  const forwarded = process.env.VERCEL
    ? request.headers['x-forwarded-for']
    : undefined;
  const first = (Array.isArray(forwarded) ? forwarded[0] : forwarded)
    ?.split(',')[0]
    .trim();
  return (first || request.ip || 'desconocida').slice(0, 64);
}
