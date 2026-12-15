'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { AlarmClock, Loader2, Save, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { SettingsCard, SettingsRows, StepperRow } from './settings-card';
import { reminderApi, type ReminderConfig } from '@/lib/api';

const pad = (n: number) => String(n).padStart(2, '0');
const toTime = ({ hour, minute }: ReminderConfig) => `${pad(hour)}:${pad(minute)}`;
const MAX_DAYS = 30;

/** Recordatorio: aviso a una hora si pasan X días sin ningún registro (lo envía la API). */
export function ReminderSettings({ pushEnabled }: { pushEnabled: boolean }) {
  const t = useTranslations('Reminder');
  const [saved, setSaved] = useState<ReminderConfig | null>(null);
  const [draft, setDraft] = useState<ReminderConfig | null>(null);
  const [busy, setBusy] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    reminderApi
      .get()
      .then((config) => {
        setSaved(config);
        setDraft(config);
      })
      .catch(() => setLoadFailed(true));
  }, [t]);

  if (!draft || !saved) {
    return (
      <div className="rounded-2xl border border-border p-4">
        {loadFailed ? (
          <p className="text-sm text-muted-foreground">{t('loadError')}</p>
        ) : (
          <Loader2 size={16} className="animate-spin text-muted-foreground" />
        )}
      </div>
    );
  }

  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
  const set = (patch: Partial<ReminderConfig>) => setDraft({ ...draft, ...patch });

  const save = async () => {
    setBusy(true);
    try {
      const config = await reminderApi.update(draft);
      setSaved(config);
      setDraft(config);
      toast.success(t('saved'));
    } catch (error) {
      console.error(error);
      toast.error(t('error'));
    } finally {
      setBusy(false);
    }
  };

  // Envía el recordatorio ya, sin contar como el aviso del día.
  const sendTest = async () => {
    setBusy(true);
    try {
      const { devices } = await reminderApi.sendTest();
      if (devices === 0) toast.error(t('testNoDevices'));
      else toast.success(t('testSent', { count: devices }));
    } catch (error) {
      console.error(error);
      toast.error(t('testError'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <SettingsCard icon={<AlarmClock size={18} />} title={t('title')} description={t('description')}>
      <SettingsRows>
        <label className="flex items-center justify-between gap-4 px-4 py-3 text-sm font-medium">
          {t('enabled')}
          <Switch checked={draft.enabled} onCheckedChange={(enabled) => set({ enabled })} />
        </label>
        <StepperRow label={t('daysLabel')} value={draft.everyDays} min={1} max={MAX_DAYS} disabled={!draft.enabled} onChange={(everyDays) => set({ everyDays })} />
        <label className="flex items-center justify-between gap-4 px-4 py-3 text-sm font-medium">
          {t('hourLabel')}
          <input
            type="time"
            value={toTime(draft)}
            disabled={!draft.enabled}
            onChange={(e) => {
              const [hour, minute] = e.target.value.split(':').map(Number);
              if (Number.isInteger(hour) && Number.isInteger(minute)) set({ hour, minute });
            }}
            className="h-9 w-36 rounded-md border border-input bg-background px-2 text-center disabled:opacity-50 [color-scheme:light] dark:[color-scheme:dark]"
          />
        </label>
      </SettingsRows>

      {draft.enabled && !pushEnabled && (
        <p className="text-sm rounded-lg border border-border bg-muted/30 px-4 py-3 text-muted-foreground">{t('needsPush')}</p>
      )}

      <div className="flex flex-wrap justify-end gap-3">
        <Button onClick={save} disabled={!dirty || busy} className="gap-2">
          {busy ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} {t('save')}
        </Button>
        <Button variant="outline" onClick={sendTest} disabled={busy} className="gap-2">
          <Send size={16} /> {t('test')}
        </Button>
      </div>
    </SettingsCard>
  );
}
