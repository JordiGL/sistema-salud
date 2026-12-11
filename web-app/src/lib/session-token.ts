/** Cookie httpOnly donde se guarda el JWT de la API. */
export const SESSION_COOKIE = 'session';

function readPayload(token: string): Record<string, unknown> | null {
  try {
    const base64 = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(base64));
  } catch {
    return null;
  }
}

function readClaim(token: string, claim: 'exp' | 'iat'): number | null {
  const value = readPayload(token)?.[claim];
  return typeof value === 'number' ? value : null;
}

/** Id de la cuenta del JWT (`sub`), o null si no se puede leer. */
export function getTokenSubject(token: string): string | null {
  const sub = readPayload(token)?.sub;
  return typeof sub === 'string' ? sub : null;
}

/** Fecha de caducidad del JWT (segundos desde 1970), o null si no se puede leer. */
export function getTokenExpiry(token: string): number | null {
  return readClaim(token, 'exp');
}

/**
 * true si el token sigue siendo válido pero ya ha pasado la mitad de su duración:
 * es el momento de renovarlo para que la sesión no caduque mientras se usa.
 */
export function shouldRenewToken(token: string, now = Date.now()): boolean {
  const exp = readClaim(token, 'exp');
  const iat = readClaim(token, 'iat');
  if (exp === null || iat === null) return false;
  const nowSeconds = now / 1000;
  return nowSeconds < exp && nowSeconds >= iat + (exp - iat) / 2;
}

/** true si el token existe y no ha caducado. */
export function isTokenValid(token: string | undefined): token is string {
  if (!token) return false;
  const exp = getTokenExpiry(token);
  return exp === null || Date.now() < exp * 1000;
}
