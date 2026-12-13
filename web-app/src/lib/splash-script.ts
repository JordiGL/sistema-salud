// Sin 'use client': lo usan el layout del servidor y la pantalla de inicio.
export const SPLASH_KEY = 'vitalai-splash';
/** Valor guardado cuando ya se ha visto entera; antes, la hora a la que empezó. */
export const SPLASH_SEEN = 'done';
/** Lo que dura la animación (destello y latido hasta 1 s, nombre hasta 1,5 s) y un respiro. */
export const SPLASH_MS = 1700;
/** Si una recarga llega tan tarde que ya debería haber acabado, aún se deja ver el final. */
export const SPLASH_MIN_HOLD_MS = 400;
/** Una hora de inicio más antigua es de otra vez (se cerró a medias): empieza de nuevo. */
export const SPLASH_RESTART_MS = 10_000;

/**
 * Antes de pintar (va en un <script> normal: el de next/script no corre hasta que carga el JS,
 * y al abrir la app instalada eso llega tarde). Si ya se vio, se oculta. Si no, apunta la hora
 * a la que empieza; y si la página se ha recargado a media animación (con varios perfiles,
 * abrir la app redirige al perfil), sigue por donde iba.
 */
export const SPLASH_SCRIPT = `try{
var v=sessionStorage.getItem('${SPLASH_KEY}'),d=document.documentElement,n=Date.now(),e=n-v;
if(v==='${SPLASH_SEEN}')d.dataset.splashSeen='1';
else if(v&&e>=0&&e<${SPLASH_RESTART_MS})d.style.setProperty('--splash-offset',-Math.min(e,${SPLASH_MS})+'ms');
else sessionStorage.setItem('${SPLASH_KEY}',String(n));
}catch(e){}`;
