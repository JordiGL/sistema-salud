// Sin 'use client': lo usan el layout del servidor y la pantalla de inicio.
export const SPLASH_KEY = 'vitalai-splash';
/** Valor guardado cuando ya se ha visto entera; antes, la hora a la que empezó. */
export const SPLASH_SEEN = 'done';
/** Lo que dura la animación (latido 0,7 s y nombre 0,9 s) y un respiro: no se espera más. */
export const SPLASH_MS = 1700;

/**
 * Antes de pintar: si ya se vio, se oculta; si la página se ha recargado a media animación
 * (con varios perfiles, abrir la app redirige al perfil), sigue por donde iba.
 */
export const SPLASH_SCRIPT = `try{
var v=sessionStorage.getItem('${SPLASH_KEY}'),d=document.documentElement;
if(v){var e=Date.now()-v;
if(v==='${SPLASH_SEEN}'||!(e<${SPLASH_MS}))d.dataset.splashSeen='1';
else d.style.setProperty('--splash-offset',-e+'ms')}
}catch(e){}`;
