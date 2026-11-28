/** Cookie httpOnly donde se guarda el JWT de la API. */
export const SESSION_COOKIE = 'session';

/** Fecha de caducidad del JWT (segundos desde 1970), o null si no se puede leer. */
export function getTokenExpiry(token: string): number | null {
  try {
    const base64 = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(atob(base64));
    return typeof payload.exp === 'number' ? payload.exp : null;
  } catch {
    return null;
  }
}

/** true si el token existe y no ha caducado. */
export function isTokenValid(token: string | undefined): token is string {
  if (!token) return false;
  const exp = getTokenExpiry(token);
  return exp === null || Date.now() < exp * 1000;
}
