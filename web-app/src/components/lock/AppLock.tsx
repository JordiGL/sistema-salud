'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { usePathname } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { Fingerprint, Loader2, Lock } from 'lucide-react';
import { authApi } from '@/lib/api';
import { isLocked, markHidden, markUnlocked, setLocked, shouldLockNow, subscribeLock } from '@/lib/app-lock';
import { clearCachedPages } from '@/lib/clear-session-data';
import { isPasskeyCancelled, verifyOnDevice } from '@/lib/passkeys';
import { Button } from '@/components/ui/button';

/** Pantalla de bloqueo: pide la huella al abrir la app y al volver a ella. */
export function AppLock() {
  const t = useTranslations('Lock');
  const locale = useLocale();
  const onLogin = /^\/\w+\/login/.test(usePathname() ?? '');
  const locked = useSyncExternalStore(subscribeLock, isLocked, () => false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // En el login no hay nada que tapar.
    if (onLogin) {
      setLocked(false);
      return;
    }
    const check = () => {
      if (shouldLockNow()) setLocked(true);
      else if (!isLocked()) markUnlocked();
    };
    const onVisibility = () => {
      if (isLocked()) return;
      if (document.visibilityState === 'hidden') markHidden();
      else check();
    };
    check();
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [onLogin]);

  if (!locked || onLogin) return null;

  const unlock = async () => {
    setBusy(true);
    setError(null);
    try {
      await verifyOnDevice();
      markUnlocked();
      setLocked(false);
    } catch (err) {
      if (!isPasskeyCancelled(err)) setError(t('error'));
    } finally {
      setBusy(false);
    }
  };

  // La salida si el sensor falla: cerrar la sesión y entrar con la contraseña. Los registros
  // pendientes de enviar no se borran.
  const usePassword = async () => {
    setBusy(true);
    setError(null);
    try {
      await authApi.logout();
    } catch {
      setError(t('offline'));
      setBusy(false);
      return;
    }
    await clearCachedPages();
    window.location.replace(`/${locale}/login`);
  };

  return (
    <div
      data-lock-screen
      role="dialog"
      aria-modal="true"
      aria-labelledby="lock-title"
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center gap-4 bg-background p-6 text-center"
    >
      <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10 text-primary">
        <Lock size={32} />
      </span>
      <h1 id="lock-title" className="text-2xl font-bold tracking-tight">
        {t('title')}
      </h1>
      {error && (
        <p role="alert" className="max-w-xs text-sm text-metric-alert">
          {error}
        </p>
      )}
      <div className="flex w-full max-w-xs flex-col gap-2">
        <Button type="button" autoFocus disabled={busy} onClick={unlock} className="h-auto py-3 rounded-xl font-bold">
          {busy ? <Loader2 className="animate-spin" /> : <Fingerprint size={18} />} {t('unlock')}
        </Button>
        <Button type="button" variant="ghost" disabled={busy} onClick={usePassword}>
          {t('password')}
        </Button>
      </div>
    </div>
  );
}
