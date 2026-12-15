'use client';

import { useEffect, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Activity, Bluetooth, ChevronsUpDown, Copy, KeyRound, Loader2, Pencil, Plus, Router, Save, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { SettingsCard, SettingsColumn, SettingsGrid, SettingsRows, StepperRow } from '@/components/settings/settings-card';
import { useAbility } from '@/components/profiles/use-ability';
import { deviceApi, type Device, type DeviceOptions } from '@/lib/api';
import { ago, isOffline } from './last-seen';
import { BandDialog } from './BandDialog';

/** Minutos: mínimo, máximo (los de la API) y salto de los botones − y +. */
const STEPS = {
  historyMinutes: { min: 5, max: 60, step: 5 },
  sustainedMinutes: { min: 1, max: 30, step: 1 },
  alertPauseMinutes: { min: 30, max: 720, step: 30 },
} as const;

/** 90 → «1 h 30 min». */
const duration = (minutes: number) =>
  [minutes >= 60 && `${Math.floor(minutes / 60)} h`, minutes % 60 > 0 && `${minutes % 60} min`].filter(Boolean).join(' ');

/** Con la lista de bandas abierta, cada cuánto se vuelve a pedir. */
const REFRESH_MS = 10_000;

type Data = { devices: Device[]; options: DeviceOptions };

/** Ventana abierta: añadir, cambiar el nombre, revocar o enseñar el token. */
type Dialog =
  | { type: 'add' }
  | { type: 'rename'; device: Device }
  | { type: 'revoke'; device: Device }
  | { type: 'token'; token: string }
  | { type: 'band'; device: Device }
  | null;

async function fetchData(): Promise<Data> {
  const [devices, options] = await Promise.all([deviceApi.list(), deviceApi.getOptions()]);
  return { devices, options };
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

  const chooseBand = (id: string, choice: { address: string | null } | { name: string }) =>
    run(async () => {
      setBandOf(null);
      setDialog(null);
      await deviceApi.chooseBand(id, choice);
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

  const pause = (id: string, paused: boolean) =>
    run(async () => {
      await deviceApi.pause(id, paused);
      await load();
    });

  const copy = (token: string) =>
    navigator.clipboard.writeText(token).then(
      () => toast.success(t('copied')),
      () => toast.error(t('error')),
    );

  const field = (key: keyof typeof STEPS) => (
    <StepperRow
      {...STEPS[key]}
      label={t(`options.${key}`)}
      value={options[key]}
      format={duration}
      disabled={!canEdit}
      onChange={(value) => setDraft({ ...options, [key]: value })}
    />
  );

  const nameField = (
    <Input autoFocus value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder={t('namePlaceholder')} aria-label={t('name')} />
  );

  return (
    <SettingsGrid>
      <SettingsColumn>
        <SettingsCard
          icon={<Router size={18} />}
          title={t('title')}
          description={t('description')}
          action={
            canEdit && (
              <Button variant="outline" onClick={() => open({ type: 'add' })} className="gap-2">
                <Plus size={16} /> {t('add')}
              </Button>
            )
          }
        >
        {data.devices.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('empty')}</p>
        ) : (
          <ul aria-label={t('title')} className="space-y-3">
            {data.devices.map((device) => (
              <li key={device.id} className="rounded-xl border border-border bg-muted/30">
                <div className="flex items-start gap-3 p-4">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{device.name}</p>
                    <p className={`text-xs ${isOffline(device.lastSeenAt) ? 'text-metric-alert' : 'text-muted-foreground'}`}>
                      {device.lastSeenAt ? t('lastSeen', { when: ago(device.lastSeenAt, locale) }) : t('never')}
                      {device.lastReadingAt && ` · ${t('lastReading', { when: ago(device.lastReadingAt, locale) })}`}
                      {device.battery !== null && ` · ${t('battery', { percent: device.battery })}`}
                    </p>
                  </div>
                  {canEdit && (
                    <div className="-my-1 flex shrink-0 gap-1">
                      <Button variant="ghost" size="icon" aria-label={t('rename')} title={t('rename')} onClick={() => open({ type: 'rename', device })}>
                        <Pencil size={16} />
                      </Button>
                      <Button variant="ghost" size="icon" aria-label={t('revoke')} title={t('revoke')} onClick={() => open({ type: 'revoke', device })}>
                        <Trash2 size={16} />
                      </Button>
                    </div>
                  )}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3">
                  {canEdit ? (
                    <Button variant="outline" onClick={() => setBandOf(device.id)} aria-haspopup="dialog" className="w-full gap-2 sm:w-auto sm:min-w-56">
                      <Bluetooth size={16} className="shrink-0 text-primary" />
                      <span className="min-w-0 flex-1 truncate text-left">{t('band.current', { name: device.band?.name ?? t('band.auto') })}</span>
                      <ChevronsUpDown size={16} className="shrink-0 text-muted-foreground" />
                    </Button>
                  ) : (
                    <p className="text-sm text-muted-foreground">{t('band.current', { name: device.band?.name ?? t('band.auto') })}</p>
                  )}
                  <label className="flex items-center gap-2 text-sm font-medium">
                    {t('pause')}
                    <Switch checked={device.paused} disabled={!canEdit || busy} onCheckedChange={(next) => void pause(device.id, next)} />
                  </label>
                </div>
              </li>
            ))}
          </ul>
        )}
        </SettingsCard>
      </SettingsColumn>

      <SettingsColumn>
        <SettingsCard icon={<Activity size={18} />} title={t('options.title')} description={t('options.description')}>
        <SettingsRows>
          {field('historyMinutes')}
          {field('sustainedMinutes')}
          {field('alertPauseMinutes')}
          <label className="flex items-center justify-between gap-4 px-4 py-3 text-sm font-medium">
            {t('options.offlineNotify')}
            <Switch checked={options.offlineNotify} disabled={!canEdit} onCheckedChange={(offlineNotify) => setDraft({ ...options, offlineNotify })} />
          </label>
        </SettingsRows>
        {canEdit && (
          <div className="flex justify-end">
            <Button onClick={save} disabled={!dirty || busy} className="gap-2">
              <Save size={16} /> {t('save')}
            </Button>
          </div>
        )}
        </SettingsCard>
      </SettingsColumn>

      <BandDialog
        device={data.devices.find((device) => device.id === bandOf) ?? null}
        onChoose={(address) => bandOf && chooseBand(bandOf, { address })}
        onName={(name) => bandOf && chooseBand(bandOf, { name })}
        onType={() => {
          const device = data.devices.find((d) => d.id === bandOf);
          setBandOf(null);
          if (device) open({ type: 'band', device });
        }}
        onClose={() => setBandOf(null)}
      />

      <ConfirmDialog
        open={dialog?.type === 'band'}
        icon={<Bluetooth size={22} />}
        title={t('band.type')}
        confirmLabel={t('save')}
        cancelLabel={t('cancel')}
        confirmDisabled={!name.trim() || busy}
        asForm
        onConfirm={() => dialog?.type === 'band' && chooseBand(dialog.device.id, { name: name.trim() })}
        onCancel={() => setDialog(null)}
      >
        <Input autoFocus value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder={t('band.typePlaceholder')} aria-label={t('band.typeLabel')} />
      </ConfirmDialog>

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
    </SettingsGrid>
  );
}
