import { clearPending } from './offline-queue';
import { PROFILE_COOKIE } from './profile-choice';

/**
 * Borra las páginas que guarda el service worker (contienen datos de salud).
 * Los registros pendientes de enviar no se tocan.
 */
export async function clearCachedPages() {
  if (typeof caches === 'undefined') return;
  try {
    const keys = await caches.keys();
    await Promise.all(keys.map((key) => caches.delete(key)));
  } catch (error) {
    console.error('No se pudo vaciar la caché:', error);
  }
}

/**
 * Al cerrar sesión, borra lo que queda de ella en el dispositivo: las páginas guardadas
 * y los registros pendientes de enviar.
 */
export async function clearSessionData() {
  clearPending();
  // Último perfil abierto: no queda rastro de la sesión anterior.
  if (typeof document !== 'undefined') {
    document.cookie = `${PROFILE_COOKIE}=; path=/; max-age=0; samesite=lax`;
  }
  await clearCachedPages();
}
