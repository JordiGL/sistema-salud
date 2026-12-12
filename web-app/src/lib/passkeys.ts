// Huella o cara del dispositivo (passkeys). Todo es opcional: si el dispositivo no la admite,
// la app no la ofrece y se entra con la contraseña.
import {
  browserSupportsWebAuthn,
  bufferToBase64URLString,
  platformAuthenticatorIsAvailable,
  sendSignal,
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

/** Cuenta → credencial registrada en este dispositivo. */
type Marks = Record<string, string>;

/** Lo guardado: las marcas de cada cuenta, o la marca antigua (sin cuenta) como texto. */
function readMarks(): Marks | string {
  try {
    const value = localStorage.getItem(DEVICE_KEY);
    if (!value) return {};
    return value.startsWith('{') ? (JSON.parse(value) as Marks) : value;
  } catch {
    return {};
  }
}

function writeMarks(marks: Marks) {
  try {
    if (Object.keys(marks).length) localStorage.setItem(DEVICE_KEY, JSON.stringify(marks));
    else localStorage.removeItem(DEVICE_KEY);
  } catch {
    // Sin almacenamiento (modo privado): solo se pierde la marca de «este dispositivo».
  }
}

/** Las marcas, adoptando la antigua para esta cuenta: así nadie tiene que activarla otra vez. */
function marksFor(userId: string): Marks {
  const marks = readMarks();
  if (typeof marks !== 'string') return marks;
  const adopted = { [userId]: marks };
  writeMarks(adopted);
  return adopted;
}

export function getDevicePasskey(userId: string): string | null {
  return marksFor(userId)[userId] ?? null;
}

export function setDevicePasskey(userId: string, id: string | null) {
  const marks = { ...marksFor(userId) };
  if (id) marks[userId] = id;
  else delete marks[userId];
  writeMarks(marks);
}

/** Alguna cuenta la tiene activada aquí (en el login aún no se sabe quién va a entrar). */
export function hasDevicePasskey(): boolean {
  const marks = readMarks();
  return typeof marks === 'string' || Object.keys(marks).length > 0;
}

/** El servidor ha rechazado esta huella: se dejan de ofrecer las marcas que puedan ser ella. */
export function forgetPasskey(id: string) {
  const marks = readMarks();
  const stale = (value: string) => value === id || value === SYNCED_PASSKEY;
  if (typeof marks === 'string') {
    if (stale(marks)) writeMarks({});
    return;
  }
  writeMarks(Object.fromEntries(Object.entries(marks).filter(([, value]) => !stale(value))));
}

/**
 * Desbloquear: el sistema comprueba la huella sin pasar por el servidor, así que funciona sin
 * conexión. Falla (lanza) si no se comprueba.
 */
export async function verifyOnDevice(userId: string): Promise<void> {
  const id = getDevicePasskey(userId);
  const response = await startAuthentication({
    optionsJSON: {
      challenge: bufferToBase64URLString(crypto.getRandomValues(new Uint8Array(32)).buffer),
      rpId: window.location.hostname,
      userVerification: 'required',
      allowCredentials: id && id !== SYNCED_PASSKEY ? [{ id, type: 'public-key' }] : [],
    },
  });
  // Huella sincronizada de la que no se sabía el identificador: ya se sabe.
  if (id === SYNCED_PASSKEY) setDevicePasskey(userId, response.id);
}

/** La huella de este dispositivo ya no está en la cuenta (quitada desde otro sitio). */
export function isPasskeyRemoved(mark: string, passkeys: { id: string }[]): boolean {
  return mark === SYNCED_PASSKEY ? passkeys.length === 0 : !passkeys.some((p) => p.id === mark);
}

/**
 * Avisa al gestor de contraseñas de que esa huella ya no sirve, para que la borre (Signal API;
 * donde no existe no pasa nada).
 */
export async function announceRemoved(id: string): Promise<void> {
  try {
    await sendSignal({ signalName: 'unknownCredential', rpID: window.location.hostname, credentialID: id });
  } catch {
    // El navegador no lo admite.
  }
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
