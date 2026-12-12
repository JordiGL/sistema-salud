/** Dominio y dirección de la web para los que valen las huellas. */
export interface PasskeyConfig {
  rpID: string;
  origin: string;
}

/**
 * La huella es opcional: en producción, sin WEBAUTHN_RP_ID y WEBAUTHN_ORIGIN queda
 * desactivada (null) y todo lo demás funciona igual. En local vale la web en el puerto 3001.
 */
export function passkeyConfig(env = process.env): PasskeyConfig | null {
  const rpID = env.WEBAUTHN_RP_ID?.trim();
  const origin = env.WEBAUTHN_ORIGIN?.trim().replace(/\/$/, '');
  if (rpID && origin) return { rpID, origin };
  if (env.NODE_ENV === 'production') return null;
  return { rpID: 'localhost', origin: 'http://localhost:3001' };
}
