// Sin 'use client': lo usa el layout del servidor.
export const LOCK_KEY = 'vital:lock';
export const UNLOCKED_KEY = 'vital:unlocked';
export const HIDDEN_AT_KEY = 'vital:hidden-at';
export const PASSKEY_KEY = 'vital:passkey';

/** La misma regla que shouldLock(), para aplicarla antes de pintar (ver su test). */
export const LOCK_SCRIPT = `try{
var s=localStorage.getItem('${LOCK_KEY}'),m=s==='0'||s==='5'?+s:1,h=sessionStorage.getItem('${HIDDEN_AT_KEY}');
if(!/^\\/\\w+\\/login/.test(location.pathname)&&localStorage.getItem('${PASSKEY_KEY}')!==null&&s!=='off'
&&(sessionStorage.getItem('${UNLOCKED_KEY}')!=='1'||(h!==null&&Date.now()-h>=m*60000)))
document.documentElement.dataset.locked='1'
}catch(e){}`;
