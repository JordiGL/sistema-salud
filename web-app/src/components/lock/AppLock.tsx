'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { usePathname } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { Fingerprint, Loader2 } from 'lucide-react';
import { authApi, passkeysApi, type Passkey } from '@/lib/api';
import {
  currentUser,
  isLocked,
  isRevoked,
  markHidden,
  markRevoked,
  markUnlocked,
  setLocked,
  shouldLockNow,
  subscribeLock,
} from '@/lib/app-lock';
import { clearCachedPages } from '@/lib/clear-session-data';
import {
  getDevicePasskey,
  isPasskeyCancelled,
  isPasskeyRemoved,
  setDevicePasskey,
  verifyOnDevice,
} from '@/lib/passkeys';
import { useSplashDone } from '@/lib/splash';
import { BrandLogo } from '@/components/dashboard/BrandLogo';
import { Button } from '@/components/ui/button';

/** Hay una comprobación de la huella empezada con la app bloqueada. */
const CHECKING_KEY = 'vital:passkey-checking';

/** Pantalla de bloqueo: pide la huella sola al abrir la app y al volver a ella. */
export function AppLock() {
  const t = useTranslations('Lock');
  const locale = useLocale();
  const onLogin = /^\/\w+\/login/.test(usePathname() ?? '');
  const locked = useSyncExternalStore(subscribeLock, isLocked, () => false);
  const [busy, setBusy] = useState(false);
  const [leaving, setLeaving] = useState(false);
  // Desbloqueada: la app ya se ve debajo mientras esta pantalla se funde.
  const [fading, setFading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const asked = useRef(false);
  // La comprobación con el servidor de si la huella sigue en la cuenta; `true` si se ha quitado.
  const checking = useRef<Promise<boolean>>(Promise.resolve(false));
  const splashDone = useSplashDone();

  const unlock = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const userId = currentUser() ?? '';
      // Si la huella se ha quitado de la cuenta, no se acepta aunque el móvil la reconozca.
      if (isRevoked(userId)) {
        setError(t('removed'));
        return;
      }
      await verifyOnDevice(userId);
      // El móvil solo sabe que el dedo es el suyo: se espera a saber si la huella sigue en la cuenta.
      if ((await checking.current) || isRevoked(userId)) {
        setError(t('removed'));
        return;
      }
      markUnlocked();
      setFading(true);
      setLocked(false);
      setTimeout(() => setFading(false), 200);
    } catch (err) {
      // Cancelada, o el navegador pide un toque antes: quedan los botones.
      if (!isPasskeyCancelled(err)) setError(t('error'));
    } finally {
      setBusy(false);
    }
  }, [t]);

  // La huella se pide sola, una vez por bloqueo y después de la pantalla de inicio. Si se cancela no insiste, tampoco al volver a
  // la app: en Android la ventana de la huella oculta la página y se pediría en bucle.
  useEffect(() => {
    if (!locked || onLogin) {
      asked.current = false;
      return;
    }
    if (!splashDone || isRevoked(currentUser() ?? '')) return;
    const timer = setTimeout(() => {
      if (asked.current || document.visibilityState !== 'visible') return;
      asked.current = true;
      unlock();
    }, 0);
    return () => clearTimeout(timer);
  }, [locked, onLogin, splashDone, unlock]);

  useEffect(() => {
    // En el login no hay nada que tapar.
    if (onLogin) {
      setLocked(false);
      return;
    }
    // Con conexión, se mira si la huella de este dispositivo se ha quitado desde otro. Si es
    // así y la app está bloqueada, no se desbloquea sola (podría ser un móvil perdido): se
    // cierra la sesión aquí y hay que entrar con la contraseña.
    const leave = async () => {
      try {
        await authApi.logoutDevice();
      } catch {
        // Sin conexión: sigue bloqueada (y apuntada) hasta que pueda cerrar la sesión.
        return;
      }
      sessionStorage.removeItem(CHECKING_KEY);
      await clearCachedPages();
      window.location.replace(`/${locale}/login`);
    };
    const syncPasskey = async (): Promise<boolean> => {
      const userId = currentUser();
      const mark = userId && getDevicePasskey(userId);
      if (!userId || !mark || !navigator.onLine) return false;
      // Se apunta antes de consultar: la huella se pide sola y puede desbloquear mientras tanto.
      // Si la página se recarga antes de la respuesta (al abrir con varios perfiles se redirige),
      // queda apuntado que empezó bloqueada.
      const wasLocked = isLocked() || sessionStorage.getItem(CHECKING_KEY) === '1';
      if (wasLocked) sessionStorage.setItem(CHECKING_KEY, '1');
      let passkeys: Passkey[];
      try {
        passkeys = await passkeysApi.list();
      } catch {
        return false;
      }
      if (!isPasskeyRemoved(mark, passkeys)) {
        sessionStorage.removeItem(CHECKING_KEY);
        return false;
      }
      if (!wasLocked && !isLocked()) {
        setDevicePasskey(userId, null);
        return false;
      }
      markRevoked(userId);
      setLocked(true);
      void leave();
      return true;
    };
    const startCheck = () => {
      checking.current = syncPasskey();
    };
    const check = () => {
      if (shouldLockNow()) {
        setLocked(true);
        startCheck();
      } else if (!isLocked()) markUnlocked();
    };
    const onVisibility = () => {
      if (isLocked()) return;
      if (document.visibilityState === 'hidden') markHidden();
      else check();
    };
    // Quitada en una visita anterior y sin haber llegado al login: se termina de salir.
    const userId = currentUser();
    if (userId && isRevoked(userId)) {
      setLocked(true);
      void leave();
    }
    check();
    // Al abrir sin bloqueo también se comprueba (check() ya lo hace si bloquea).
    if (!isLocked()) startCheck();
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [onLogin, locale]);

  if ((!locked && !fading) || onLogin) return null;

  // La salida si el sensor falla: cerrar la sesión de este dispositivo y entrar con la
  // contraseña. Los registros pendientes de enviar no se borran.
  const usePassword = async () => {
    setLeaving(true);
    setError(null);
    try {
      await authApi.logoutDevice();
    } catch {
      setError(t('offline'));
      setLeaving(false);
      return;
    }
    await clearCachedPages();
    window.location.replace(`/${locale}/login`);
  };

  return (
    <div
      data-lock-screen
      aria-hidden={!locked || undefined}
      role="dialog"
      aria-modal="true"
      aria-labelledby="lock-title"
      className={`app-background fixed inset-0 z-[100] flex flex-col items-center overflow-y-auto bg-background p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-center sm:justify-center sm:gap-8 ${
        locked ? '' : 'pointer-events-none animate-out fade-out duration-200 fill-mode-forwards'
      }`}
    >
      <h1 id="lock-title" className="sr-only">
        {t('title')}
      </h1>
      <div className="flex flex-1 flex-col items-center justify-center gap-10 sm:flex-none">
        <BrandLogo large />
        <div className="flex flex-col items-center gap-3">
          <button
            type="button"
            autoFocus
            aria-label={t('unlock')}
            disabled={busy || leaving}
            onClick={unlock}
            className={`flex h-28 w-28 items-center justify-center rounded-lg border bg-card text-primary shadow-sm transition-colors hover:bg-hover active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
              busy ? 'animate-pulse border-primary' : 'border-border'
            }`}
          >
            <Fingerprint size={56} />
          </button>
          {/* Una sola línea de estado: qué hacer, que se está esperando o qué ha fallado. */}
          <p role="status" aria-live="polite" className={`min-h-10 max-w-xs text-sm ${error ? 'text-metric-alert' : 'text-muted-foreground'}`}>
            {error ?? (busy ? t('waiting') : t('tap'))}
          </p>
        </div>
      </div>
      <div className="flex w-full max-w-xs flex-col gap-2">
        {/* No espera a la huella: si el sensor se queda colgado, hay salida. */}
        <Button type="button" variant="ghost" disabled={leaving} onClick={usePassword}>
          {leaving && <Loader2 className="animate-spin" />} {t('password')}
        </Button>
      </div>
    </div>
  );
}
