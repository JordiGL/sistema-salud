'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { AlarmClock, Loader2, Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { reminderApi, type ReminderConfig } from '@/lib/api';

const HOURS = Array.from({ length: 24 }, (_, h) => h);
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
      <section className="bg-card border border-border rounded-2xl shadow-sm p-5">
        {loadFailed ? (
          <p className="text-sm text-muted-foreground">{t('loadError')}</p>
        ) : (
          <Loader2 size={16} className="animate-spin text-muted-foreground" />
        )}
      </section>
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

  return (
    <section className="bg-card border border-border rounded-2xl shadow-sm p-5 space-y-4">
      <div className="flex items-start gap-3">
        <div className="p-2 rounded-lg bg-primary/10 text-primary">
          <AlarmClock size={18} />
        </div>
        <div className="flex-1">
          <h3 className="font-semibold">{t('title')}</h3>
          <p className="text-sm text-muted-foreground">{t('description')}</p>
        </div>
      </div>

      <label className="flex items-center gap-3 text-sm font-medium cursor-pointer w-fit">
        <input
          type="checkbox"
          checked={draft.enabled}
          onChange={(e) => set({ enabled: e.target.checked })}
          className="h-4 w-4 accent-primary"
        />
        {t('enabled')}
      </label>

      <div className={`flex flex-wrap items-center gap-2 text-sm ${draft.enabled ? '' : 'opacity-50'}`}>
        <span>{t('everyDays')}</span>
        <input
          type="number"
          inputMode="numeric"
          min={1}
          max={MAX_DAYS}
          value={draft.everyDays}
          disabled={!draft.enabled}
          aria-label={`${t('everyDays')} … ${t('days')}`}
          onChange={(e) => {
            const value = Math.round(Number(e.target.value));
            if (value >= 1 && value <= MAX_DAYS) set({ everyDays: value });
          }}
          className="h-9 w-16 rounded-md border border-input bg-background px-2 text-center"
        />
        <span>{t('days')}</span>
        <span>{t('hour')}</span>
        <Select value={String(draft.hour)} onValueChange={(v) => set({ hour: Number(v) })} disabled={!draft.enabled}>
          <SelectTrigger className="h-9 w-24 text-sm" aria-label={t('hour')}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {HOURS.map((h) => (
              <SelectItem key={h} value={String(h)}>{`${String(h).padStart(2, '0')}:00`}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {draft.enabled && !pushEnabled && (
        <p className="text-sm rounded-lg border border-border bg-muted/30 px-4 py-3 text-muted-foreground">{t('needsPush')}</p>
      )}

      <Button onClick={save} disabled={!dirty || busy} className="gap-2">
        {busy ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} {t('save')}
      </Button>
    </section>
  );
}
