/**
 * Límite de intentos en memoria por clave (p. ej. IP). Cada instancia del servidor
 * lleva su propia cuenta: no es exacto en Vercel, pero frena la fuerza bruta.
 */
export function createRateLimiter(limit: number, windowMs: number) {
  const hits = new Map<string, number[]>();

  return function check(key: string, now = Date.now()): { allowed: boolean; retryAfter: number } {
    const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
    if (recent.length >= limit) {
      hits.set(key, recent);
      return { allowed: false, retryAfter: Math.ceil((recent[0] + windowMs - now) / 1000) };
    }
    recent.push(now);
    hits.set(key, recent);
    // Limpieza para que el mapa no crezca sin fin.
    if (hits.size > 1000) {
      for (const [k, times] of hits) if (times.every((t) => now - t >= windowMs)) hits.delete(k);
    }
    return { allowed: true, retryAfter: 0 };
  };
}
