'use client';

import { useEffect, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Bell, BellOff, Loader2, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { notificationsApi } from '@/lib/api';
import { ReminderSettings } from './ReminderSettings';
import { ProfileAlertsSettings } from './ProfileAlertsSettings';
import { useAbility } from '@/components/profiles/use-ability';
import { disablePush, enablePush, getPushState, updatePush, type PushLevel, type PushState } from '@/lib/push';

// El nivel elegido se recuerda en el dispositivo (la API lo guarda, pero no lo devuelve).
const LEVEL_KEY = 'vitalai-push-level';
const readLevel = (): PushLevel =>
  typeof window !== 'undefined' && localStorage.getItem(LEVEL_KEY) === 'warning' ? 'warning' : 'danger';

/** Activar o desactivar las notificaciones de alertas en este dispositivo. */
export function NotificationSettings() {
  const t = useTranslations('Notifications');
  const locale = useLocale();
  const [state, setState] = useState<PushState | null>(null);
  const [subscription, setSubscription] = useState<PushSubscription | null>(null);
  const [level, setLevel] = useState<PushLevel>(readLevel);
  const [busy, setBusy] = useState(false);
  const canEdit = useAbility().can('update', 'Reminder');

  useEffect(() => {
    getPushState()
      .then(({ state, subscription }) => {
        setState(state);
        setSubscription(subscription);
      })
      .catch(() => setState('unsupported'));
  }, []);

  const run = async (action: () => Promise<void>, errorKey = 'error') => {
    setBusy(true);
    try {
      await action();
    } catch (error) {
      console.error(error);
      toast.error(t(errorKey));
    } finally {
      setBusy(false);
    }
  };

  const enable = () =>
    run(async () => {
      const next = await enablePush(level, locale);
      setState(next);
      const current = await getPushState();
      setSubscription(current.subscription);
      if (next === 'on') toast.success(t('enabled'));
    });

  const disable = () =>
    run(async () => {
      if (subscription) await disablePush(subscription);
      setSubscription(null);
      setState('off');
    });

  const changeLevel = (value: PushLevel) => {
    setLevel(value);
    localStorage.setItem(LEVEL_KEY, value);
    if (subscription) run(() => updatePush(subscription, value, locale));
  };

  const sendTest = () =>
    run(async () => {
      if (subscription) await notificationsApi.sendTest(subscription.endpoint);
    }, 'testError');

  return (
    <section className="divide-y divide-border">
    <div className="p-5 space-y-4">
      <div className="flex items-start gap-3">
        <div className="p-2 rounded-lg bg-primary/10 text-primary">
          {state === 'on' ? <Bell size={18} /> : <BellOff size={18} />}
        </div>
        <div className="flex-1">
          <h3 className="font-semibold">{t('title')}</h3>
          <p className="text-sm text-muted-foreground">{t('description')}</p>
        </div>
      </div>

      {state === null && <Loader2 size={16} className="animate-spin text-muted-foreground" />}

      {(state === 'unsupported' || state === 'needs-install' || state === 'denied') && (
        <p className="text-sm rounded-lg border border-border bg-muted/30 px-4 py-3 text-muted-foreground">
          {t(state)}
        </p>
      )}

      {(state === 'off' || state === 'on') && (
        <div className="flex flex-wrap items-center gap-3">
          <Select value={level} onValueChange={(v) => changeLevel(v as PushLevel)} disabled={busy}>
            <SelectTrigger className="h-9 w-auto min-w-[200px] gap-2 whitespace-nowrap [&>span]:line-clamp-none text-sm" aria-label={t('level')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="danger">{t('levels.danger')}</SelectItem>
              <SelectItem value="warning">{t('levels.warning')}</SelectItem>
            </SelectContent>
          </Select>

          {state === 'off' ? (
            <Button onClick={enable} disabled={busy} className="gap-2">
              {busy ? <Loader2 size={16} className="animate-spin" /> : <Bell size={16} />} {t('enable')}
            </Button>
          ) : (
            <>
              <Button variant="outline" onClick={sendTest} disabled={busy} className="gap-2">
                <Send size={16} /> {t('test')}
              </Button>
              <Button variant="outline" onClick={disable} disabled={busy} className="gap-2">
                <BellOff size={16} /> {t('disable')}
              </Button>
            </>
          )}
        </div>
      )}
    </div>
    <ProfileAlertsSettings />
    {/* El recordatorio es del perfil abierto: lo configura quien puede editarlo. */}
    {canEdit && <ReminderSettings pushEnabled={state === 'on'} />}
    </section>
  );
}
