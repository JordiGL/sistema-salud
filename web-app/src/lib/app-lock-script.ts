// Sin 'use client': lo usa el layout del servidor.
export const LOCK_KEY = 'vital:lock';
export const UNLOCKED_KEY = 'vital:unlocked';
export const HIDDEN_AT_KEY = 'vital:hidden-at';
export const PASSKEY_KEY = 'vital:passkey';
/**
 * Cuenta cuya huella se ha quitado desde otro dispositivo mientras la app estaba bloqueada.
 * Hasta llegar al login, la app sigue bloqueada y no acepta la huella (MEJORAS-19).
 */
export const REVOKED_KEY = 'vital:passkey-revoked';

/**
 * La misma regla que shouldLock(), para aplicarla antes de pintar (ver su test). La cuenta
 * abierta la pone el servidor en `<html data-user>`.
 */
export const LOCK_SCRIPT = `try{
var u=document.documentElement.dataset.user,k=localStorage.getItem('${PASSKEY_KEY}'),s=localStorage.getItem('${LOCK_KEY}'),m=s==='0'||s==='5'?+s:1,h=sessionStorage.getItem('${HIDDEN_AT_KEY}');
if(!/^\\/\\w+\\/login/.test(location.pathname)&&u&&(localStorage.getItem('${REVOKED_KEY}')===u||k&&(k[0]!=='{'||JSON.parse(k)[u])&&s!=='off'
&&(sessionStorage.getItem('${UNLOCKED_KEY}')!=='1'||(h!==null&&Date.now()-h>=m*60000))))
document.documentElement.dataset.locked='1'
}catch(e){}`;
