import { notificationsApi } from '@/lib/api';

export type PushLevel = 'danger' | 'warning';

/**
 * Situación de las notificaciones en este dispositivo:
 * - unsupported: el navegador no las admite (o la app no tiene service worker, p. ej. en desarrollo).
 * - needs-install: iPhone/iPad sin instalar la app (iOS solo las permite instalada).
 * - denied: el permiso está bloqueado en el navegador.
 * - off / on: desactivadas / activadas en este dispositivo.
 */
export type PushState = 'unsupported' | 'needs-install' | 'denied' | 'off' | 'on';

const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent);
const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches;

/** La clave VAPID viene en base64url; el navegador la quiere en bytes. */
export function base64UrlToBytes(base64Url: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64Url.length % 4)) % 4);
  const base64 = (base64Url + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

async function getRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator)) return null;
  return (await navigator.serviceWorker.getRegistration()) ?? null;
}

export async function getPushState(): Promise<{ state: PushState; subscription: PushSubscription | null }> {
  if (typeof window === 'undefined' || !('Notification' in window) || !('PushManager' in window)) {
    return { state: isIOS() && !isStandalone() ? 'needs-install' : 'unsupported', subscription: null };
  }
  const registration = await getRegistration();
  if (!registration) return { state: 'unsupported', subscription: null };
  if (Notification.permission === 'denied') return { state: 'denied', subscription: null };

  const subscription = await registration.pushManager.getSubscription();
  return { state: subscription ? 'on' : 'off', subscription };
}

/** Pide permiso, suscribe el dispositivo y lo registra en la API. */
export async function enablePush(level: PushLevel, locale: string): Promise<PushState> {
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return permission === 'denied' ? 'denied' : 'off';

  const registration = await getRegistration();
  if (!registration) return 'unsupported';

  const { publicKey } = await notificationsApi.getPublicKey();
  const subscription =
    (await registration.pushManager.getSubscription()) ??
    (await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: base64UrlToBytes(publicKey),
    }));

  await notificationsApi.subscribe(subscription.toJSON(), level, locale);
  return 'on';
}

/** Cambia el nivel (o el idioma) de un dispositivo ya suscrito. */
export async function updatePush(subscription: PushSubscription, level: PushLevel, locale: string) {
  await notificationsApi.subscribe(subscription.toJSON(), level, locale);
}

export async function disablePush(subscription: PushSubscription): Promise<void> {
  await notificationsApi.unsubscribe(subscription.endpoint).catch(() => {});
  await subscription.unsubscribe();
}
