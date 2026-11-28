import { clearPending } from './offline-queue';

/**
 * Al cerrar sesión, borra lo que queda de ella en el dispositivo: las páginas guardadas
 * por el service worker (contienen datos de salud) y los registros pendientes de enviar.
 */
export async function clearSessionData() {
  clearPending();
  if (typeof caches === 'undefined') return;
  try {
    const keys = await caches.keys();
    await Promise.all(keys.map((key) => caches.delete(key)));
  } catch (error) {
    console.error('No se pudo vaciar la caché:', error);
  }
}
