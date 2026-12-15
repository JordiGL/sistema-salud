'use client';

import { useEffect, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { BellOff, Bluetooth, ChevronsUpDown, Copy, KeyRound, Loader2, Pencil, Plus, Router, Save, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { useAbility } from '@/components/profiles/use-ability';
import { deviceApi, type Device, type DeviceOptions } from '@/lib/api';
import { APP_TIME_ZONE } from '@/config/time';
import { ago, isOffline } from './last-seen';
import { BandSheet } from './BandSheet';

const CHOICES = {
  historyMinutes: [5, 10, 15, 30, 60],
  sustainedMinutes: [1, 3, 5, 10, 15, 30],
  alertPauseMinutes: [30, 60, 120, 240, 720],
} as const;
const PAUSE_MINUTES = 60;
/** Con la lista de bandas abierta, cada cuánto se vuelve a pedir. */
const REFRESH_MS = 10_000;

type Data = { devices: Device[]; options: DeviceOptions; until: string | null };

/** Ventana abierta: añadir, cambiar el nombre, revocar o enseñar el token. */
type Dialog =
  | { type: 'add' }
  | { type: 'rename'; device: Device }
  | { type: 'revoke'; device: Device }
  | { type: 'token'; token: string }
  | null;

async function fetchData(): Promise<Data> {
  const [devices, options, { until }] = await Promise.all([deviceApi.list(), deviceApi.getOptions(), deviceApi.getPause()]);
  return { devices, options, until };
}

/** Bases en casa del perfil abierto: cuáles hay, cómo vigilan y la pausa de avisos. */
export function DeviceSettings() {
  const t = useTranslations('Devices');
  const locale = useLocale();
  const canEdit = useAbility().can('update', 'Device');
  const [data, setData] = useState<Data | null>(null);
  const [failed, setFailed] = useState(false);
  const [draft, setDraft] = useState<DeviceOptions | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  /** Base de la que se está eligiendo la banda. */
  const [bandOf, setBandOf] = useState<string | null>(null);

  useEffect(() => {
    fetchData()
      .then(setData)
      .catch(() => setFailed(true));
  }, []);

  const load = async () => setData(await fetchData());

  // La base va contando qué ve: la lista se renueva mientras está abierta.
  useEffect(() => {
    if (!bandOf) return;
    const timer = setInterval(() => void fetchData().then(setData).catch(() => {}), REFRESH_MS);
    return () => clearInterval(timer);
  }, [bandOf]);

  if (!data) {
    return (
      <div className="p-5">
        {failed ? (
          <p className="text-sm text-muted-foreground">{t('loadError')}</p>
        ) : (
          <Loader2 size={16} className="animate-spin text-muted-foreground" />
        )}
      </div>
    );
  }

  const options = draft ?? data.options;
  const dirty = JSON.stringify(options) !== JSON.stringify(data.options);

  /** Hace el cambio y avisa si falla. */
  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    try {
      await action();
    } catch (error) {
      console.error(error);
      toast.error(t('error'));
    } finally {
      setBusy(false);
    }
  };

  const open = (next: Dialog) => {
    setName(next?.type === 'rename' ? next.device.name : '');
    setDialog(next);
  };

  const add = () =>
    run(async () => {
      const { token } = await deviceApi.create(name.trim());
      setDialog({ type: 'token', token });
      await load();
    });

  const rename = (id: string) =>
    run(async () => {
      await deviceApi.rename(id, name.trim());
      setDialog(null);
      await load();
    });

  const revoke = (id: string) =>
    run(async () => {
      await deviceApi.revoke(id);
      setDialog(null);
      await load();
    });

  const chooseBand = (id: string, address: string | null) =>
    run(async () => {
      setBandOf(null);
      await deviceApi.chooseBand(id, address);
      await load();
      toast.success(t('band.saved'));
    });

  const save = () =>
    run(async () => {
      const saved = await deviceApi.updateOptions(options);
      setData({ ...data, options: saved });
      setDraft(null);
      toast.success(t('saved'));
    });

  const pause = (minutes: number) =>
    run(async () => {
      const { until } = await deviceApi.pause(minutes);
      setData({ ...data, until });
    });

  const copy = (token: string) =>
    navigator.clipboard.writeText(token).then(
      () => toast.success(t('copied')),
      () => toast.error(t('error')),
    );

  const field = (key: keyof typeof CHOICES) => (
    <label className="flex flex-wrap items-center justify-between gap-2 text-sm">
      <span className="font-medium">{t(`options.${key}`)}</span>
      <select
        value={options[key]}
        disabled={!canEdit}
        onChange={(e) => setDraft({ ...options, [key]: Number(e.target.value) })}
        className="h-9 rounded-md border border-input bg-background px-2 [color-scheme:light] dark:[color-scheme:dark]"
      >
        {CHOICES[key].map((n) => (
          <option key={n} value={n}>
            {t('minutes', { count: n })}
          </option>
        ))}
      </select>
    </label>
  );

  const nameField = (
    <Input autoFocus value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder={t('namePlaceholder')} aria-label={t('name')} />
  );

  return (
    <div className="divide-y divide-border">
      <section className="p-5 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h3 className="font-semibold">{t('title')}</h3>
          {canEdit && (
            <Button variant="outline" onClick={() => open({ type: 'add' })} className="gap-2">
              <Plus size={16} /> {t('add')}
            </Button>
          )}
        </div>
        {data.devices.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('empty')}</p>
        ) : (
          <ul aria-label={t('title')} className="divide-y divide-border rounded-xl border border-border">
            {data.devices.map((device) => (
              <li key={device.id} className="flex flex-wrap items-center gap-3 p-3">
                <Router size={18} aria-hidden className={`shrink-0 ${isOffline(device.lastSeenAt) ? 'text-metric-alert' : 'text-muted-foreground'}`} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{device.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {device.lastSeenAt ? t('lastSeen', { when: ago(device.lastSeenAt, locale) }) : t('never')}
                    {device.lastReadingAt && ` · ${t('lastReading', { when: ago(device.lastReadingAt, locale) })}`}
                    {device.battery !== null && ` · ${t('battery', { percent: device.battery })}`}
                  </p>
                </div>
                {canEdit && (
                  <div className="flex shrink-0 gap-1">
                    <Button variant="ghost" size="icon" aria-label={t('rename')} title={t('rename')} onClick={() => open({ type: 'rename', device })}>
                      <Pencil size={16} />
                    </Button>
                    <Button variant="ghost" size="icon" aria-label={t('revoke')} title={t('revoke')} onClick={() => open({ type: 'revoke', device })}>
                      <Trash2 size={16} />
                    </Button>
                  </div>
                )}
                {canEdit ? (
                  <Button variant="outline" onClick={() => setBandOf(device.id)} aria-haspopup="dialog" className="w-full justify-between gap-2">
                    <Bluetooth size={16} className="shrink-0 text-primary" />
                    <span className="min-w-0 flex-1 truncate text-left">{t('band.current', { name: device.band?.name ?? t('band.auto') })}</span>
                    <ChevronsUpDown size={16} className="shrink-0 text-muted-foreground" />
                  </Button>
                ) : (
                  <p className="w-full text-xs text-muted-foreground">{t('band.current', { name: device.band?.name ?? t('band.auto') })}</p>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="p-5 space-y-3">
        <h3 className="font-semibold">{t('options.title')}</h3>
        {field('historyMinutes')}
        {field('sustainedMinutes')}
        {field('alertPauseMinutes')}
        <label className="flex items-center justify-between gap-3 text-sm font-medium">
          {t('options.offlineNotify')}
          <Switch checked={options.offlineNotify} disabled={!canEdit} onCheckedChange={(offlineNotify) => setDraft({ ...options, offlineNotify })} />
        </label>
        {canEdit && (
          <Button onClick={save} disabled={!dirty || busy} className="gap-2">
            <Save size={16} /> {t('save')}
          </Button>
        )}
      </section>

      <section className="p-5 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-medium" role="status">
          {data.until
            ? t('pausedUntil', { time: new Date(data.until).toLocaleTimeString(locale, { timeZone: APP_TIME_ZONE, hour: '2-digit', minute: '2-digit' }) })
            : t('pauseHint')}
        </p>
        {canEdit && (
          <Button variant="outline" disabled={busy} onClick={() => pause(data.until ? 0 : PAUSE_MINUTES)} className="gap-2">
            <BellOff size={16} /> {data.until ? t('resume') : t('pause')}
          </Button>
        )}
      </section>

      <BandSheet
        device={data.devices.find((device) => device.id === bandOf) ?? null}
        onChoose={(address) => bandOf && chooseBand(bandOf, address)}
        onClose={() => setBandOf(null)}
      />

      <ConfirmDialog
        open={dialog?.type === 'add'}
        icon={<Router size={22} />}
        title={t('addTitle')}
        confirmLabel={t('add')}
        cancelLabel={t('cancel')}
        confirmDisabled={!name.trim() || busy}
        asForm
        onConfirm={add}
        onCancel={() => setDialog(null)}
      >
        {nameField}
      </ConfirmDialog>

      <ConfirmDialog
        open={dialog?.type === 'rename'}
        icon={<Pencil size={22} />}
        title={t('rename')}
        confirmLabel={t('save')}
        cancelLabel={t('cancel')}
        confirmDisabled={!name.trim() || busy}
        asForm
        onConfirm={() => dialog?.type === 'rename' && rename(dialog.device.id)}
        onCancel={() => setDialog(null)}
      >
        {nameField}
      </ConfirmDialog>

      <ConfirmDialog
        open={dialog?.type === 'revoke'}
        icon={<Trash2 size={22} />}
        title={t('revokeTitle', { name: dialog?.type === 'revoke' ? dialog.device.name : '' })}
        description={t('revokeWarning')}
        confirmLabel={t('revoke')}
        cancelLabel={t('cancel')}
        destructive
        confirmDisabled={busy}
        onConfirm={() => dialog?.type === 'revoke' && revoke(dialog.device.id)}
        onCancel={() => setDialog(null)}
      />

      <ConfirmDialog
        open={dialog?.type === 'token'}
        icon={<KeyRound size={22} />}
        title={t('tokenTitle')}
        description={t('tokenWarning')}
        confirmLabel={t('copy')}
        cancelLabel={t('close')}
        onConfirm={() => dialog?.type === 'token' && copy(dialog.token)}
        onCancel={() => setDialog(null)}
      >
        <p className="flex items-start gap-2 rounded-lg bg-muted/50 p-3">
          <Copy size={14} aria-hidden className="mt-1 shrink-0 text-muted-foreground" />
          <code className="break-all text-sm" data-testid="device-token">
            {dialog?.type === 'token' ? dialog.token : ''}
          </code>
        </p>
      </ConfirmDialog>
    </div>
  );
}
