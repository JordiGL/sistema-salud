// Huella o cara del dispositivo (passkeys). Todo es opcional: si el dispositivo no la admite,
// la app no la ofrece y se entra con la contraseña.
import {
  browserSupportsWebAuthn,
  bufferToBase64URLString,
  platformAuthenticatorIsAvailable,
  startAuthentication,
} from '@simplewebauthn/browser';
import { PASSKEY_KEY as DEVICE_KEY } from './app-lock-script';

// DEVICE_KEY guarda la credencial registrada aquí (solo su identificador, no es secreto).
/** El dispositivo ya la tenía (sincronizada desde otro) y no dice con qué identificador. */
export const SYNCED_PASSKEY = 'synced';

export async function hasPlatformSensor(): Promise<boolean> {
  try {
    return browserSupportsWebAuthn() && (await platformAuthenticatorIsAvailable());
  } catch {
    return false;
  }
}

export function getDevicePasskey(): string | null {
  try {
    return localStorage.getItem(DEVICE_KEY);
  } catch {
    return null;
  }
}

export function setDevicePasskey(id: string | null) {
  try {
    if (id) localStorage.setItem(DEVICE_KEY, id);
    else localStorage.removeItem(DEVICE_KEY);
  } catch {
    // Sin almacenamiento (modo privado): solo se pierde la marca de «este dispositivo».
  }
}

/**
 * Desbloquear: el sistema comprueba la huella sin pasar por el servidor, así que funciona sin
 * conexión. Falla (lanza) si no se comprueba.
 */
export async function verifyOnDevice(): Promise<void> {
  const id = getDevicePasskey();
  await startAuthentication({
    optionsJSON: {
      challenge: bufferToBase64URLString(crypto.getRandomValues(new Uint8Array(32)).buffer),
      rpId: window.location.hostname,
      userVerification: 'required',
      allowCredentials: id && id !== SYNCED_PASSKEY ? [{ id, type: 'public-key' }] : [],
    },
  });
}

/** El usuario ha cerrado la ventana de la huella o se ha agotado el tiempo. */
export const isPasskeyCancelled = (error: unknown) =>
  error instanceof Error && (error.name === 'NotAllowedError' || error.name === 'AbortError');

/** Nombre corto para la lista de dispositivos, p. ej. «Android · Chrome». */
export function deviceName(userAgent: string): string {
  const find = (list: [RegExp, string][]) => list.find(([pattern]) => pattern.test(userAgent))?.[1];
  const system = find([
    [/iPhone/, 'iPhone'],
    [/iPad/, 'iPad'],
    [/Android/, 'Android'],
    [/Windows/, 'Windows'],
    [/Mac OS X/, 'Mac'],
    [/Linux/, 'Linux'],
  ]);
  const browser = find([
    [/Edg(e|A|iOS)?\//, 'Edge'],
    [/SamsungBrowser/, 'Samsung Internet'],
    [/Firefox|FxiOS/, 'Firefox'],
    [/Chrome|CriOS/, 'Chrome'],
    [/Safari/, 'Safari'],
  ]);
  return [system, browser].filter(Boolean).join(' · ') || '?';
}
