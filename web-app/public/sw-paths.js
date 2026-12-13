// Direcciones del service worker. Aparte de sw.js para poder probarlas.

// Parámetros que solo dicen en qué pantalla se está: la página guardada es la misma.
// (Los mismos nombres que SECTION_PARAM y SETTINGS_PARAM de la web.) `perfil` se mantiene:
// cada perfil se guarda por separado y nunca se enseña uno con otro elegido.
const SCREEN_PARAMS = ['seccion', 'ajustes', 'pestana', 'nuevo'];

/** La dirección sin los parámetros de pantalla (la página que se guarda para usarla sin conexión). */
function pageKey(href) {
  const url = new URL(href);
  for (const param of SCREEN_PARAMS) url.searchParams.delete(param);
  return url.href;
}

/**
 * La página principal con un perfil (`/ca?perfil=…`) también se guarda como `/ca`, que es donde
 * se abre la app instalada: con conexión, el servidor lleva de ahí al último perfil abierto (el de
 * la cookie); sin conexión, se abre esa misma página. Null si no es la página principal con perfil.
 */
function homeKey(href) {
  const url = new URL(href);
  if (!/^\/[a-z]{2}\/?$/.test(url.pathname) || !url.searchParams.get('perfil')) return null;
  return url.origin + url.pathname.replace(/\/$/, '');
}

if (typeof module !== 'undefined') module.exports = { pageKey, homeKey, SCREEN_PARAMS };
