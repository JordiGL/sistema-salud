'use client';

import { useCallback, useEffect, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { AlertTriangle, Check, Copy, KeyRound, LayoutGrid, Loader2, ShieldCheck, ShieldMinus, ShieldPlus, UserCheck, UserPlus, UserX, X } from 'lucide-react';
import { toast } from 'sonner';
import { ApiError, adminApi, type Account } from '@/lib/api';
import { APP_TIME_ZONE } from '@/config/time';
import type { AppModule } from '@/components/modules-provider';
import { ModulesDialog } from './ModulesDialog';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { IconAction } from '@/components/ui/icon-action';

/** Contraseña temporal recién creada: solo se ve hasta cerrar el aviso. */
interface ShownPassword {
  email: string;
  password: string;
}

/**
 * Gestión de cuentas (solo administradores): crear cuentas con contraseña temporal,
 * restablecer contraseñas, desactivar y dar permiso de administrador. No muestra
 * perfiles ni datos de salud de nadie.
 */
export function AdminAccounts({ myId }: { myId: string }) {
  const t = useTranslations('Admin');
  const locale = useLocale();
  const [accounts, setAccounts] = useState<Account[] | null>(null);
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [shown, setShown] = useState<ShownPassword | null>(null);
  /** Cuenta cuyos módulos se están viendo (ventana abierta). */
  const [modulesOf, setModulesOf] = useState<string | null>(null);
  // Acción delicada pendiente de confirmar en una ventana.
  const [confirming, setConfirming] = useState<{ kind: 'promote' | 'reset' | 'disable'; account: Account } | null>(null);

  const load = useCallback(() => {
    adminApi.list().then(setAccounts).catch(() => toast.error(t('error')));
  }, [t]);
  useEffect(load, [load]);

  const fail = (err: unknown) => {
    const message = err instanceof ApiError ? err.message : '';
    toast.error(t(message === 'EMAIL_IN_USE' ? 'emailInUse' : message === 'INVALID_EMAIL' ? 'invalidEmail' : 'error'));
  };

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const { account, temporaryPassword } = await adminApi.create(email, name);
      setShown({ email: account.email, password: temporaryPassword });
      setEmail('');
      setName('');
      load();
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  }

  async function act(action: () => Promise<unknown>) {
    try {
      await action();
      load();
    } catch (err) {
      fail(err);
    }
  }

  const resetPassword = (account: Account) =>
    act(async () => {
      const { temporaryPassword } = await adminApi.resetPassword(account.id);
      setShown({ email: account.email, password: temporaryPassword });
    });

  // Reactivar es inmediato; hacer administrador, restablecer la contraseña y desactivar piden confirmación.
  const toggleDisabled = (account: Account) => {
    if (account.disabled) {
      act(() => adminApi.update(account.id, { disabled: false }));
      return;
    }
    setConfirming({ kind: 'disable', account });
  };

  const toggleAdmin = (account: Account) => {
    if (!account.isAdmin) {
      setConfirming({ kind: 'promote', account });
      return;
    }
    act(() => adminApi.update(account.id, { isAdmin: false }));
  };

  const confirmAction = () => {
    const pending = confirming;
    setConfirming(null);
    if (!pending) return;
    const { kind, account } = pending;
    if (kind === 'promote') act(() => adminApi.update(account.id, { isAdmin: true }));
    else if (kind === 'reset') resetPassword(account);
    else act(() => adminApi.update(account.id, { disabled: true }));
  };

  const toggleModule = (account: Account, module: AppModule) =>
    act(() => adminApi.setModule(account.id, module, !account.modules.includes(module)));

  return (
    <div className="space-y-5">
      <div>
        <h3 className="font-semibold">{t('title')}</h3>
        <p className="text-sm text-muted-foreground">{t('hint')}</p>
      </div>

      {shown && (
        <div role="status" className="rounded-xl border border-primary/30 bg-primary/5 p-4 space-y-3">
          <p className="text-sm">{t('tempText', { email: shown.email })}</p>
          <div className="flex flex-wrap items-center gap-2">
            <code className="rounded-lg bg-background border border-border px-3 py-2 text-lg font-mono tracking-wider select-all">
              {shown.password}
            </code>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => navigator.clipboard?.writeText(shown.password).then(() => toast.success(t('copied')))}
            >
              <Copy size={14} /> {t('copy')}
            </Button>
            <Button type="button" size="sm" onClick={() => setShown(null)}>
              {t('done')}
            </Button>
          </div>
        </div>
      )}

      <form onSubmit={create} className="grid gap-3 sm:grid-cols-[minmax(0,18rem)_minmax(0,18rem)_auto] sm:items-end sm:justify-start">
        <div className="space-y-1.5">
          <Label htmlFor="new-account-email">{t('email')}</Label>
          <Input id="new-account-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="new-account-name">{t('name')}</Label>
          <Input id="new-account-name" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <Button type="submit" disabled={busy || !email}>
          {busy ? <Loader2 className="animate-spin" /> : <UserPlus size={16} />} {t('create')}
        </Button>
      </form>

      {accounts === null ? (
        <Loader2 className="animate-spin text-muted-foreground" />
      ) : (
        <ul className="divide-y divide-border rounded-xl border border-border">
          {accounts.map((account) => {
            const isMe = account.id === myId;
            return (
              <li key={account.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
                <div className="min-w-0">
                  <p className="font-medium truncate">
                    {account.name || account.email}
                    {isMe && <span className="ml-2 text-xs text-muted-foreground">({t('you')})</span>}
                  </p>
                  {account.name && <p className="text-sm text-muted-foreground truncate">{account.email}</p>}
                  <p className="text-xs text-muted-foreground flex flex-wrap gap-x-2">
                    {account.isAdmin && (
                      <span className="inline-flex items-center gap-1 text-primary">
                        <ShieldCheck size={12} /> {t('admin')}
                      </span>
                    )}
                    {account.disabled && <span className="text-metric-alert">{t('disabled')}</span>}
                    {account.mustChangePassword && <span>{t('pending')}</span>}
                    {account.passkeys > 0 && <span>{t('passkeys', { count: account.passkeys })}</span>}
                    <span>
                      {account.lastLoginAt ? t('lastLogin', {
                            date: new Date(account.lastLoginAt).toLocaleString(locale, {
                              timeZone: APP_TIME_ZONE,
                              dateStyle: 'short',
                              timeStyle: 'short',
                            }),
                          }) : t('never')}
                    </span>
                  </p>
                </div>
                {/* Solo iconos: el nombre va en aria-label y title (se ve al pasar el ratón). */}
                <div className="flex gap-2">
                  {/* La propia contraseña se cambia con «Cambiar contraseña», arriba. */}
                  {!isMe && (
                    <IconAction label={t('resetPassword')} onClick={() => setConfirming({ kind: 'reset', account })}>
                      <KeyRound />
                    </IconAction>
                  )}
                  {/* Los administradores tienen siempre todos los módulos. */}
                  {!account.isAdmin && (
                    <IconAction
                      label={t('modules')}
                      onClick={() => setModulesOf(account.id)}
                    >
                      <LayoutGrid />
                    </IconAction>
                  )}
                  {!isMe && (
                    <>
                      <IconAction label={t(account.isAdmin ? 'removeAdmin' : 'makeAdmin')} onClick={() => toggleAdmin(account)}>
                        {account.isAdmin ? <ShieldMinus /> : <ShieldPlus />}
                      </IconAction>
                      <IconAction
                        label={t(account.disabled ? 'enable' : 'disable')}
                        destructive={!account.disabled}
                        onClick={() => toggleDisabled(account)}
                      >
                        {account.disabled ? <UserCheck /> : <UserX />}
                      </IconAction>
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <ModulesDialog
        account={accounts?.find((a) => a.id === modulesOf) ?? null}
        onClose={() => setModulesOf(null)}
        onToggle={toggleModule}
      />
      <ConfirmDialog
        open={confirming !== null}
        icon={confirming?.kind === 'promote' ? <ShieldPlus size={22} /> : confirming?.kind === 'reset' ? <KeyRound size={22} /> : <UserX size={22} />}
        destructive={confirming?.kind === 'disable'}
        title={confirming ? t(`${confirming.kind}Title`, { email: confirming.account.email }) : ''}
        description={confirming ? t(`${confirming.kind}Text`) : undefined}
        confirmLabel={confirming ? t(`${confirming.kind}Confirm`) : ''}
        cancelLabel={t('cancel')}
        onConfirm={confirmAction}
        onCancel={() => setConfirming(null)}
      >
        {confirming?.kind === 'promote' && (
          <>
            <div>
              <p className="mb-2 text-sm font-semibold">{t('promoteCan')}</p>
              <ul className="space-y-1.5 text-sm text-muted-foreground">
                {[1, 2, 3, 4].map((n) => (
                  <li key={n} className="flex items-start gap-2">
                    <Check size={16} className="mt-0.5 shrink-0 text-primary" />
                    {t(`promoteCan${n}`)}
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-lg border border-border bg-muted/40 p-3">
              <p className="mb-1 text-sm font-semibold">{t('promoteCannot')}</p>
              <p className="flex items-start gap-2 text-sm text-muted-foreground">
                <X size={16} className="mt-0.5 shrink-0" />
                {t('promoteCannot1')}
              </p>
            </div>
          </>
        )}
        {confirming && confirming.kind !== 'promote' && (
          <ul className="space-y-1.5 rounded-lg border border-border bg-muted/40 p-3 text-sm text-muted-foreground">
            {[1, 2].map((n) => (
              <li key={n} className="flex items-start gap-2">
                <Check size={16} className="mt-0.5 shrink-0 text-primary" />
                {t(`${confirming.kind}Note${n}`)}
              </li>
            ))}
          </ul>
        )}
        {confirming?.kind === 'disable' && confirming.account.soleOwnerProfiles > 0 && (
          <p className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm">
            <AlertTriangle size={16} className="mt-0.5 shrink-0 text-destructive" />
            {t('disableSoleOwner', { count: confirming.account.soleOwnerProfiles })}
          </p>
        )}
      </ConfirmDialog>
    </div>
  );
}

