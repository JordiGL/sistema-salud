/** Cookie httpOnly donde se guarda el JWT de la API. */
export const SESSION_COOKIE = 'session';

function readClaim(token: string, claim: 'exp' | 'iat'): number | null {
  try {
    const base64 = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(atob(base64));
    return typeof payload[claim] === 'number' ? payload[claim] : null;
  } catch {
    return null;
  }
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
