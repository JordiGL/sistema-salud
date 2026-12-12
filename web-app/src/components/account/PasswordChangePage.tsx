'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { ArrowLeft, KeyRound } from 'lucide-react';
import { authApi } from '@/lib/api';
import { clearSessionData } from '@/lib/clear-session-data';
import { SECTION_PARAM, SETTINGS_TAB_PARAM, sectionValue, settingsTabValue } from '@/lib/section';
import { Button } from '@/components/ui/button';
import { ChangePasswordForm } from './ChangePasswordForm';

/**
 * Página para cambiar la contraseña. required: ha entrado con una contraseña temporal y
 * no puede seguir sin cambiarla (solo puede cerrar sesión); si no, se puede volver.
 */
export function PasswordChangePage({ required }: { required: boolean }) {
  const t = useTranslations('Account');
  const tDashboard = useTranslations('Dashboard');
  const locale = useLocale();
  const router = useRouter();
  // Se llega desde Ajustes → Cuenta: a ahí se vuelve.
  const home = `/${locale}`;
  const settings = `${home}?${SECTION_PARAM}=${sectionValue('settings')}&${SETTINGS_TAB_PARAM}=${settingsTabValue('account')}`;

  async function logout() {
    await authApi.logout().catch(() => undefined);
    await clearSessionData();
    router.replace(`/${locale}/login`);
  }

  return (
    <div className="app-background min-h-screen flex items-center justify-center p-4">
      <div className="bg-card max-w-md w-full rounded-2xl shadow-sm border border-border p-8 space-y-6">
        <div className="text-center">
          <div className="bg-primary/10 w-16 h-16 rounded-2xl flex items-center justify-center mx-auto mb-6 text-primary">
            <KeyRound size={32} />
          </div>
          <h1 className="text-2xl font-bold tracking-tight">{t(required ? 'requiredTitle' : 'pageTitle')}</h1>
          <p className="text-muted-foreground text-sm mt-3">{t(required ? 'requiredText' : 'pageText')}</p>
        </div>
        <div className="flex justify-center">
          <ChangePasswordForm
            temporary={required}
            onDone={() => {
              router.replace(required ? home : settings);
              router.refresh();
            }}
          />
        </div>
        <div className="text-center">
          {required ? (
            <Button variant="ghost" size="sm" onClick={logout}>
              {tDashboard('logout')}
            </Button>
          ) : (
            <Button variant="ghost" size="sm" onClick={() => router.push(settings)}>
              <ArrowLeft size={16} /> {t('back')}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
