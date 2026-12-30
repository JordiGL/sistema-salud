'use client';

import { Reveal } from '@/components/ui/password-input';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Lock, ArrowRight, Fingerprint, Loader2, Mail } from 'lucide-react';
import { clearRevoked, markUnlocked } from '@/lib/app-lock';
import { forgetPasskey, hasDevicePasskey, hasPlatformSensor, isPasskeyCancelled, setDevicePasskey } from '@/lib/passkeys';
import { ApiError, authApi } from '@/lib/api';
import { clearCachedPages } from '@/lib/clear-session-data';
import { toast } from 'sonner';
import { useTranslations, useLocale } from 'next-intl';
import { Button } from "@/components/ui/button";
import { ModeToggle } from '@/components/mode-toggle';
import { useSwitchLocale } from '@/components/locale-provider';
import type { Locale } from '@/config/locales';

export default function LoginPage() {
  const t = useTranslations();
  const locale = useLocale();
  const switchLocale = useSwitchLocale();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Solo se ofrece la huella donde ya se ha activado: sin ninguna guardada, el sistema
  // pediría una llave USB.
  const [passkey, setPasskey] = useState(false);
  const router = useRouter();

  useEffect(() => {
    // Si se llega aquí porque se quitó la huella desde otro dispositivo, ya no hay que bloquear.
    clearRevoked();
    hasPlatformSensor().then((sensor) => setPasskey(sensor && hasDevicePasskey()));
  }, []);

  // Aquí se llega sin sesión (también si ha caducado sola): no deben quedar en el
  // dispositivo páginas con datos. Sin conexión no se toca nada.
  useEffect(() => {
    if (navigator.onLine) clearCachedPages();
  }, []);

  const enter = () => {
    // Recién identificado: no hay que desbloquear.
    markUnlocked();
    toast.success(t('Toast.loginSuccess'));
    // replace: el login no queda en el historial, así "atrás" no vuelve a él.
    router.replace(`/${locale}`);
    router.refresh();
  };

  const handlePasskey = async () => {
    setLoading(true);
    setError(null);
    try {
      const { id, userId } = await authApi.loginWithPasskey();
      setDevicePasskey(userId, id);
      enter();
    } catch (err) {
      // Si se cancela no se dice nada: se queda en la pantalla, con la contraseña.
      if (!isPasskeyCancelled(err)) {
        // La huella ya no vale (quitada o cuenta restablecida): no se vuelve a ofrecer.
        if (err instanceof ApiError && err.status === 401) {
          forgetPasskey((err.data as { passkeyId?: string } | undefined)?.passkeyId ?? '');
          setPasskey(hasDevicePasskey());
        }
        const message = t(
          err instanceof ApiError && err.status === 429 ? 'Toast.loginTooManyAttempts' : 'Passkeys.loginError',
        );
        setError(message);
        toast.error(message);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      // La web guarda el token en una cookie httpOnly.
      await authApi.login({ username, password });

      enter();
    } catch (err) {
      // 429: demasiados intentos seguidos.
      const key =
        err instanceof ApiError && err.status === 429
          ? 'Toast.loginTooManyAttempts'
          : err instanceof ApiError && err.message === 'TEMP_PASSWORD_EXPIRED'
            ? 'Toast.loginTempExpired'
            : 'Toast.loginError';
      const message = t(key);
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="app-background min-h-screen bg-muted/10 flex flex-col">
      {/* Barra superior: idioma y tema, también antes de iniciar sesión. */}
      <header className="flex items-center justify-end gap-4 px-4 py-3 border-b border-border bg-card/50">
        <div className="flex gap-1">
            {(['es', 'ca'] as Locale[]).map((code) => (
              <button key={code} type="button" onClick={() => switchLocale(code)} aria-pressed={locale === code} className={`inline-flex items-center justify-center h-7 min-w-10 px-2.5 pt-1 rounded-sm text-xs leading-none font-bold transition-all active:scale-[0.97] ${locale === code ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground bg-muted/30 hover:bg-hover hover:text-foreground'}`}>
                {code.toUpperCase()}
              </button>
            ))}
        </div>
        <ModeToggle />
      </header>

      <main className="flex-1 flex items-center justify-center p-4">
      <div className="bg-card max-w-md w-full rounded-2xl shadow-sm border border-border p-8 animate-in fade-in duration-200">


        <div className="text-center mb-8">
          <div className="bg-primary/10 w-16 h-16 rounded-2xl flex items-center justify-center mx-auto mb-6 text-primary transition-transform hover:scale-105 duration-300">
            <Lock size={32} />
          </div>
          {/* El nombre como en el logo (BrandLogo.tsx). */}
          <h1 className="flex items-center justify-center text-3xl font-black tracking-tighter">
            <span className="bg-gradient-to-r from-logo-from to-logo-to bg-clip-text text-transparent">Vital</span>
            <span className="ml-1 inline-flex items-center rounded bg-logo-to px-2 py-1 text-base font-bold leading-none text-logo-ink">ai</span>
          </h1>
          <p className="text-muted-foreground text-sm mt-3 leading-relaxed">{t('Login.subtitle')}</p>
        </div>

        <form onSubmit={handleLogin} className={`space-y-5 ${error ? 'shake' : ''}`}>

          {/* CAMPO CORREO */}
          <div className="space-y-2">
            <div className="relative group">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-muted-foreground group-focus-within:text-primary transition-colors">
                <Mail size={18} />
              </div>
              <input
                type="email"
                inputMode="email"
                name="username"
                autoComplete="username"
                aria-label={t('Login.usernamePlaceholder')}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder={t('Login.usernamePlaceholder')}
                className={`w-full p-3 pl-10 bg-background border rounded-xl outline-none transition-all text-sm ${error ? 'border-destructive ring-1 ring-destructive' : 'border-input focus:border-ring focus:ring-1 focus:ring-ring hover:border-accent-foreground/50'}`}
                required
              />
            </div>
          </div>

          {/* CAMPO PASSWORD */}
          <div className="space-y-2">
            <div className="relative group">
              <div className="absolute inset-y-0 left-0 pl-3 z-10 flex items-center pointer-events-none text-muted-foreground group-focus-within:text-primary transition-colors">
                <Lock size={18} />
              </div>
              <Reveal>
                {(type) => (
                  <input
                    type={type}
                    name="password"
                    autoComplete="current-password"
                    aria-label={t('Login.passwordPlaceholder')}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={t('Login.passwordPlaceholder')}
                    className={`w-full p-3 pl-10 pr-11 bg-background border rounded-xl outline-none transition-all text-sm ${error ? 'border-destructive ring-1 ring-destructive' : 'border-input focus:border-ring focus:ring-1 focus:ring-ring hover:border-accent-foreground/50'}`}
                    required
                  />
                )}
              </Reveal>
            </div>
          </div>

          {error && (
            <div role="alert" className="p-3 rounded-lg bg-destructive/10 border border-destructive/20 flex items-center justify-center gap-2 text-metric-alert text-xs font-medium animate-in slide-in-from-top-1">
              <span>{error}</span>
            </div>
          )}

          <Button
            type="submit"
            disabled={loading || !password || !username}
            className="w-full h-auto py-3.5 rounded-xl font-bold shadow-lg shadow-primary/20 hover:shadow-xl hover:shadow-primary/30 transition-all flex items-center justify-center gap-2 text-base mt-2"
          >
            {loading ? <Loader2 className="animate-spin" /> : <>{t('Login.button')} <ArrowRight size={18} /></>}
          </Button>
        </form>

        {passkey && (
          <Button
            type="button"
            variant="outline"
            disabled={loading}
            onClick={handlePasskey}
            className="w-full h-auto py-3 mt-3 rounded-xl font-bold"
          >
            <Fingerprint size={18} /> {t('Passkeys.login')}
          </Button>
        )}
      </div>
      </main>
    </div>
  );
}