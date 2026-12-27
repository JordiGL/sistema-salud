'use client';

import { DELETE_BUTTON } from '@/components/ui/row-actions';
import { useEffect, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Activity, Bluetooth, Check, Copy, Cpu, Download, Link2, Wifi, Loader2, Pencil, Plus, Power, RefreshCw, Router, Save, Settings as SettingsIcon, Smartphone, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Input } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import { Switch } from '@/components/ui/switch';
import { SettingsCard, SettingsColumn, SettingsGrid, SettingsRows, StepperRow } from '@/components/settings/settings-card';
import { useAbility } from '@/components/profiles/use-ability';
import { deviceApi, type Device, type DeviceCommandKind, type DeviceOptions, type Peripheral } from '@/lib/api';
import { ago, isOffline } from './last-seen';
import { AddPeripheralDialog } from './AddPeripheralDialog';
import { PeripheralList } from './PeripheralList';
import { useLastOrderText, useSoftwareText } from './SoftwareStatus';

/** Minutos: mínimo, máximo (los de la API) y salto de los botones − y +. */
const STEPS = {
  historyMinutes: { min: 5, max: 60, step: 5 },
  sustainedMinutes: { min: 1, max: 30, step: 1 },
  alertPauseMinutes: { min: 30, max: 720, step: 30 },
} as const;

/** 90 → «1 h 30 min». */
const duration = (minutes: number) =>
  [minutes >= 60 && `${Math.floor(minutes / 60)} h`, minutes % 60 > 0 && `${minutes % 60} min`].filter(Boolean).join(' ');

/** Cada cuánto se vuelve a pedir la lista de bases (cuándo se conectaron, qué ven, su versión). */
const REFRESH_MS = 10_000;
/** Con la orden de instalación a la vista, cada cuánto se mira si la base ya se ha emparejado. */
const PAIRING_POLL_MS = 3_000;
/** La app de Android (MEJORAS-31). */
const APK_PATH = '/movil/vitalai.apk';

/** Qué va a hacer de base: solo cambia las instrucciones, el código es el mismo. */
type Target = 'raspberry' | 'phone';

const isAndroid = () => /android/i.test(navigator.userAgent);

/** Enlace que abre solo nuestra app con el código puesto; sin ella instalada, la descarga. */
const appLink = (code: string) =>
  `intent://pair?code=${encodeURIComponent(code)}#Intent;scheme=vitalai;package=cat.vitalai.movil;` +
  `S.browser_fallback_url=${encodeURIComponent(window.location.origin + APK_PATH)};end`;

type Data = { devices: Device[]; options: DeviceOptions };

/** Ventana abierta: añadir, cambiar el nombre, revocar o enseñar el token. */
type Dialog =
  | { type: 'add' }
  | { type: 'rename'; device: Device }
  | { type: 'revoke'; device: Device }
  | { type: 'relink'; device: Device }
  // `device`: la base que se vuelve a enlazar, tal como era al pedir el código.
  | { type: 'pairing'; code: string; expiresAt: string; command: string; name: string; known: string[]; device?: Device; target: Target; android: boolean }
  | { type: 'typed'; device: Device }
  | { type: 'options'; device: Device }
  | { type: 'software'; device: Device }
  | { type: 'restart'; device: Device }
  | { type: 'remove'; device: Device; peripheral: Peripheral }
  | null;

/** Si ya se ha canjeado el código: hay una base nueva o, al volver a enlazar, la misma con otro token (de él sale `wifiCode`). */
const isPaired = ({ device, known }: { device?: Device; known: string[] }, devices: Device[]) =>
  device
    ? devices.some((d) => d.id === device.id && d.wifiCode !== device.wifiCode)
    : devices.some((d) => !known.includes(d.id));

async function fetchData(): Promise<Data> {
  const [devices, options] = await Promise.all([deviceApi.list(), deviceApi.getOptions()]);
  return { devices, options };
}

/** Copiar, dentro de la ventana de instalar: con `done`, ya copiado (lo dice y enseña una marca). */
function CopyButton({ label, done, onClick }: { label: string; done: string | null; onClick: () => void }) {
  return (
    <>
      <Button
        size="icon"
        className="shrink-0"
        aria-label={label}
        title={label}
        onClick={onClick}
      >
        {done ? <Check size={18} aria-hidden /> : <Copy size={18} aria-hidden />}
      </Button>
      <span role="status" className="sr-only">{done}</span>
    </>
  );
}

/** Bases en casa del perfil abierto: cuáles hay, cómo vigilan y la pausa de avisos. */
export function DeviceSettings() {
  const t = useTranslations('Devices');
  const ts = useTranslations('Devices.software');
  const softwareText = useSoftwareText();
  const lastOrderText = useLastOrderText();
  const locale = useLocale();
  const canEdit = useAbility().can('update', 'Device');
  const [copied, setCopied] = useState<string | null>(null);
  const [data, setData] = useState<Data | null>(null);
  const [failed, setFailed] = useState(false);
  const [draft, setDraft] = useState<DeviceOptions | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  // Para que el panel de las opciones abiertas desaparezca solo al caducar.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);
  /** Base a la que se está añadiendo un aparato. */
  const [addingTo, setAddingTo] = useState<string | null>(null);

  useEffect(() => {
    fetchData()
      .then(setData)
      .catch(() => setFailed(true));
  }, []);

  const load = async () => setData(await fetchData());

  // La base va contando qué ve y cuándo se conectó: la lista se renueva sola mientras se mira la pantalla,
  // y en cuanto se vuelve a ella.
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === 'visible') void fetchData().then(setData).catch(() => {});
    };
    const timer = setInterval(refresh, REFRESH_MS);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);

  // Con el código a la vista se espera a la base: en cuanto se empareja, sale en la lista y se cierra.
  const pairing = dialog?.type === 'pairing' ? dialog : null;
  useEffect(() => {
    if (!pairing) return;
    const timer = setInterval(() => {
      void fetchData()
        .then((next) => {
          if (!isPaired(pairing, next.devices)) return;
          setData(next);
          setDialog(null);
          toast.success(ts('pairing.done', { name: pairing.name }));
        })
        .catch(() => {});
    }, PAIRING_POLL_MS);
    return () => clearInterval(timer);
  }, [pairing, ts]);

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

  // Las ventanas guardan la base tal como era al abrirlas: lo que cambia después (orden pedida, versión…) se lee de la lista.
  const latest = (device: Device) => data.devices.find((d) => d.id === device.id) ?? device;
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

  /** Pide el código, para una base nueva o para una que ya existe, y enseña cómo instalar con él. */
  const askCode = (device?: Device) =>
    run(async () => {
      const [{ code, expiresAt }, { apiUrl }] = await Promise.all([
        device ? deviceApi.relink(device.id) : deviceApi.createPairing(name.trim()),
        fetch('/api/base-url', { cache: 'no-store' }).then((r) => r.json() as Promise<{ apiUrl: string }>),
      ]);
      const command = `curl -fsSL ${window.location.origin}/base/instalar.sh | sh -s -- ${code} ${apiUrl}`;
      const android = isAndroid();
      const phone = device ? device.software?.platform === 'android' : android;
      setDialog({ type: 'pairing', code, expiresAt, command, name: device?.name ?? name.trim(), known: data.devices.map((d) => d.id), device: device && latest(device), target: phone ? 'phone' : 'raspberry', android });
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

  const addPeripheral = (id: string, choice: { address: string } | { name: string }) =>
    run(async () => {
      setAddingTo(null);
      setDialog(null);
      await deviceApi.addPeripheral(id, choice);
      await load();
      toast.success(t('peripherals.added'));
    });

  const requestWifi = (id: string) =>
    run(async () => {
      const wifiRequest = await deviceApi.requestWifi(id);
      setData((current) => current && { ...current, devices: current.devices.map((d) => (d.id === id ? { ...d, wifiRequest } : d)) });
      setDialog(null);
      toast.success(t('wifi.requested'));
    });

  const requestCommand = (id: string, kind: DeviceCommandKind) =>
    run(async () => {
      const command = await deviceApi.requestCommand(id, kind);
      setData((current) => current && { ...current, devices: current.devices.map((d) => (d.id === id ? { ...d, command } : d)) });
      setDialog(null);
      toast.success(ts('requested'));
    });

  const setAutoUpdate = (id: string, enabled: boolean) =>
    run(async () => {
      await deviceApi.setAutoUpdate(id, enabled);
      setData((current) => current && { ...current, devices: current.devices.map((d) => (d.id === id ? { ...d, autoUpdate: enabled } : d)) });
    });

  const removePeripheral = (id: string, peripheralId: string) =>
    run(async () => {
      await deviceApi.removePeripheral(id, peripheralId);
      setDialog(null);
      await load();
    });

  const save = () =>
    run(async () => {
      const saved = await deviceApi.updateOptions(options);
      setData({ ...data, options: saved });
      setDraft(null);
      toast.success(t('saved'));
    });

  const pause = (id: string, peripheralId: string, paused: boolean) =>
    run(async () => {
      await deviceApi.pausePeripheral(id, peripheralId, paused);
      await load();
    });

  const copy = (token: string) =>
    navigator.clipboard.writeText(token).then(
      () => toast.success(t('copied')),
      () => toast.error(t('error')),
    );

  /** El botón enseña una marca unos segundos. */
  const copyText = (text: string) =>
    navigator.clipboard.writeText(text).then(
      () => {
        setCopied(text);
        setTimeout(() => setCopied(null), 2000);
      },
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
              <Button onClick={() => open({ type: 'add' })} className="gap-2">
                <Plus size={16} /> {t('newBase')}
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
                <div className="flex flex-wrap items-start gap-3 p-4">
                  {/* En el móvil, los botones bajan a su fila antes de dejar el texto en una columna estrecha. */}
                  <div className="min-w-0 flex-1 basis-44">
                    <p className="flex items-center gap-1.5 font-medium">
                      {device.software?.platform === 'android' ? (
                        <Smartphone size={16} role="img" aria-label={ts('pairing.phone')} className="shrink-0 text-muted-foreground" />
                      ) : (
                        // Quien solo mira no sabe qué es cada base: sin icono antes que uno equivocado.
                        canEdit && <Cpu size={16} role="img" aria-label="Raspberry" className="shrink-0 text-muted-foreground" />
                      )}
                      <span className="truncate">{device.name}</span>
                    </p>
                    <p className={`text-xs ${isOffline(device.lastSeenAt) ? 'text-metric-alert' : 'text-muted-foreground'}`}>
                      {device.lastSeenAt ? t('lastSeen', { when: ago(device.lastSeenAt, locale) }) : t('never')}
                      {device.lastReadingAt && ` · ${t('lastReading', { when: ago(device.lastReadingAt, locale) })}`}
                    </p>
                    {(() => {
                      const status = softwareText(device);
                      return status && <p className={`text-xs ${status.problem ? 'font-medium text-metric-alert' : 'text-muted-foreground'}`}>{status.text}</p>;
                    })()}
                  </div>
                  {canEdit && (
                    <div className="-my-1 ml-auto flex shrink-0 gap-1">
                      {device.wifiCode && device.software?.platform !== 'android' && (
                        <Button size="icon" className="h-8 w-8" aria-label={t('options.baseOptions', { name: device.name })} title={t('options.baseOptions', { name: device.name })} aria-haspopup="dialog" onClick={() => open({ type: 'options', device })}>
                          <SettingsIcon size={16} />
                        </Button>
                      )}
                      {device.software?.platform !== 'android' && (
                        <>
                        <Button size="icon" className="h-8 w-8" aria-label={ts('open', { name: device.name })} title={ts('open', { name: device.name })} aria-haspopup="dialog" onClick={() => open({ type: 'software', device })}>
                          <RefreshCw size={16} />
                        </Button>
                        <Button size="icon" className="h-8 w-8" aria-label={ts('restartOpen', { name: device.name })} title={ts('restartOpen', { name: device.name })} aria-haspopup="dialog" onClick={() => open({ type: 'restart', device })}>
                          <Power size={16} />
                        </Button>
                        </>
                      )}
                      <Button size="icon" className="h-8 w-8" aria-label={ts('relink.open', { name: device.name })} title={ts('relink.open', { name: device.name })} aria-haspopup="dialog" onClick={() => open({ type: 'relink', device })}>
                        <Link2 size={16} />
                      </Button>
                      <Button size="icon" className="h-8 w-8" aria-label={t('rename')} title={t('rename')} onClick={() => open({ type: 'rename', device })}>
                        <Pencil size={16} />
                      </Button>
                      <Button variant="outline" size="icon" aria-label={t('revoke')} title={t('revoke')} onClick={() => open({ type: 'revoke', device })} className={DELETE_BUTTON}>
                        <Trash2 size={16} />
                      </Button>
                    </div>
                  )}
                </div>
                {device.wifiRequest && Date.parse(device.wifiRequest.expiresAt) > now && (
                  <section aria-label={t('options.panelTitle')} className="mx-4 mb-3 space-y-2 rounded-lg border border-primary/40 bg-primary/5 p-3">
                    <h3 className="flex items-center gap-2 text-sm font-semibold">
                      <SettingsIcon size={16} aria-hidden className="text-primary" /> {t('options.panelTitle')}
                    </h3>
                    <p className="text-sm text-muted-foreground">
                      {t('wifi.code')}{' '}
                      <button type="button" onClick={() => void copy(device.wifiRequest!.code)} aria-label={t('wifi.copy', { code: device.wifiRequest.code })} title={t('wifi.copy', { code: device.wifiRequest.code })} className="inline-flex items-center gap-1 rounded font-mono font-semibold text-foreground hover:text-primary">
                        {device.wifiRequest.code} <Copy size={12} aria-hidden />
                      </button>
                      {' · '}
                      {t('options.validUntil', { time: new Date(device.wifiRequest.expiresAt).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' }) })}
                    </p>
                    <ol className="list-decimal space-y-1 pl-5 text-sm">
                      <li>{t('options.step1')}</li>
                      <li>{t('options.step2')}</li>
                      <li>{t('options.step3', { code: device.wifiRequest.code })}</li>
                    </ol>
                  </section>
                )}
                <PeripheralList
                  device={device}
                  canEdit={canEdit}
                  busy={busy}
                  onPause={(peripheral, paused) => void pause(device.id, peripheral.id, paused)}
                  onRemove={(peripheral) => open({ type: 'remove', device, peripheral })}
                  onAdd={() => setAddingTo(device.id)}
                />
              </li>
            ))}
          </ul>
        )}
        </SettingsCard>
      </SettingsColumn>

      <SettingsColumn>
        {/* Solo la banda de pulso usa estos ajustes: sin ninguna, no hay nada que vigilar. */}
        {data.devices.some((device) => device.peripherals.some((p) => p.type === 'heart')) && (
          <SettingsCard icon={<Activity size={18} />} title={t('options.title')} description={t('options.description')}>
            <SettingsRows>
              {field('historyMinutes')}
              {field('sustainedMinutes')}
              {field('alertPauseMinutes')}
            </SettingsRows>
          </SettingsCard>
        )}
        <SettingsCard icon={<Router size={18} />} title={t('options.alertsTitle')} description={t('options.alertsDescription')}>
          <SettingsRows>
            <label className="flex items-center justify-between gap-4 px-4 py-3 text-sm font-medium">
              {t('options.offlineNotify')}
              <Switch checked={options.offlineNotify} disabled={!canEdit} onCheckedChange={(offlineNotify) => setDraft({ ...options, offlineNotify })} />
            </label>
          </SettingsRows>
        </SettingsCard>
        {canEdit && (
          <div className="flex justify-end">
            <Button onClick={save} disabled={!dirty || busy} className="gap-2">
              <Save size={16} /> {t('save')}
            </Button>
          </div>
        )}
      </SettingsColumn>

      <AddPeripheralDialog
        device={data.devices.find((device) => device.id === addingTo) ?? null}
        onChoose={(address) => addingTo && addPeripheral(addingTo, { address })}
        onName={(name) => addingTo && addPeripheral(addingTo, { name })}
        onType={() => {
          const device = data.devices.find((d) => d.id === addingTo);
          setAddingTo(null);
          if (device) open({ type: 'typed', device });
        }}
        onClose={() => setAddingTo(null)}
      />

      <ConfirmDialog
        open={dialog?.type === 'typed'}
        icon={<Bluetooth size={22} />}
        title={t('peripherals.type')}
        confirmLabel={t('add')}
        cancelLabel={t('cancel')}
        confirmDisabled={!name.trim() || busy}
        asForm
        onConfirm={() => dialog?.type === 'typed' && addPeripheral(dialog.device.id, { name: name.trim() })}
        onCancel={() => setDialog(null)}
      >
        <Input autoFocus value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder={t('peripherals.typePlaceholder')} aria-label={t('peripherals.typeLabel')} />
      </ConfirmDialog>

      <ConfirmDialog
        open={dialog?.type === 'options'}
        icon={<SettingsIcon size={22} />}
        title={t('options.baseOptions', { name: dialog?.type === 'options' ? dialog.device.name : '' })}
        confirmLabel={t('options.open')}
        cancelLabel={t('cancel')}
        confirmDisabled={busy}
        onConfirm={() => dialog?.type === 'options' && requestWifi(dialog.device.id)}
        onCancel={() => setDialog(null)}
      >
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">{t('options.intro')}</p>
          <section aria-label={t('options.changes')} className="space-y-2">
            <h3 className="text-sm font-semibold">{t('options.changes')}</h3>
            <div className="space-y-1 rounded-lg border border-border p-3">
              <h4 className="flex items-center gap-2 text-sm font-semibold">
                <Wifi size={16} aria-hidden className="text-primary" /> {t('wifi.section')}
              </h4>
              <p className="text-sm text-muted-foreground">{t('wifi.hint')}</p>
            </div>
          </section>
          {dialog?.type === 'options' && dialog.device.wifiCode && (
            <p className="text-xs text-muted-foreground">{t('options.fixedCode', { code: dialog.device.wifiCode })}</p>
          )}
        </div>
      </ConfirmDialog>

      <ConfirmDialog
        open={dialog?.type === 'software'}
        icon={<RefreshCw size={22} />}
        title={ts('title', { name: dialog?.type === 'software' ? dialog.device.name : '' })}
        confirmLabel={ts('update')}
        cancelLabel={t('cancel')}
        confirmDisabled={busy || (dialog?.type === 'software' && !!latest(dialog.device).command)}
        onConfirm={() => dialog?.type === 'software' && requestCommand(dialog.device.id, 'update')}
        onCancel={() => setDialog(null)}
      >
        {dialog?.type === 'software' && (() => {
          const device = latest(dialog.device);
          const status = softwareText(device);
          const done = lastOrderText(device);
          return (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">{ts('intro')}</p>
              <p className={`text-sm ${status?.problem ? 'font-medium text-metric-alert' : ''}`}>{status?.text ?? ts('unknown')}</p>
              {done && !device.command && <p className="text-xs text-muted-foreground">{done}</p>}
              <div className="flex items-start justify-between gap-4 rounded-lg border border-border p-3">
                <div className="min-w-0 space-y-0.5">
                  <p id={`auto-${device.id}`} className="text-sm font-medium">{ts('auto')}</p>
                  <p className="text-sm text-muted-foreground">{ts('autoHint')}</p>
                </div>
                <Switch checked={device.autoUpdate === true} disabled={busy} aria-labelledby={`auto-${device.id}`} onCheckedChange={(enabled) => void setAutoUpdate(device.id, enabled)} />
              </div>
            </div>
          );
        })()}
      </ConfirmDialog>

      <ConfirmDialog
        open={dialog?.type === 'restart'}
        icon={<Power size={22} />}
        title={ts('restartTitle', { name: dialog?.type === 'restart' ? dialog.device.name : '' })}
        confirmLabel={ts('restart')}
        cancelLabel={t('cancel')}
        confirmDisabled={busy || (dialog?.type === 'restart' && !!latest(dialog.device).command)}
        onConfirm={() => dialog?.type === 'restart' && requestCommand(dialog.device.id, 'restart')}
        onCancel={() => setDialog(null)}
      >
        <p className="text-sm text-muted-foreground">{ts('restartHint')}</p>
      </ConfirmDialog>

      <ConfirmDialog
        open={dialog?.type === 'remove'}
        icon={<Trash2 size={22} />}
        title={t('peripherals.removeTitle', { name: dialog?.type === 'remove' ? dialog.peripheral.name : '' })}
        confirmLabel={t('peripherals.removeConfirm')}
        cancelLabel={t('cancel')}
        destructive
        confirmDisabled={busy}
        onConfirm={() => dialog?.type === 'remove' && removePeripheral(dialog.device.id, dialog.peripheral.id)}
        onCancel={() => setDialog(null)}
      />

      <ConfirmDialog
        open={dialog?.type === 'add'}
        icon={<Router size={22} />}
        title={t('addTitle')}
        confirmLabel={ts('pairing.next')}
        cancelLabel={t('cancel')}
        confirmDisabled={!name.trim() || busy}
        asForm
        onConfirm={() => askCode()}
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
        open={dialog?.type === 'relink'}
        icon={<Link2 size={22} />}
        title={ts('relink.title', { name: dialog?.type === 'relink' ? dialog.device.name : '' })}
        description={ts('relink.warning')}
        confirmLabel={ts('pairing.next')}
        cancelLabel={t('cancel')}
        confirmDisabled={busy}
        onConfirm={() => dialog?.type === 'relink' && askCode(dialog.device)}
        onCancel={() => setDialog(null)}
      />

      <ConfirmDialog
        open={dialog?.type === 'pairing'}
        icon={pairing?.device ? <Link2 size={22} /> : <Router size={22} />}
        title={pairing?.device ? ts('relink.open', { name: pairing.name }) : ts('pairing.title')}
        cancelLabel={t('close')}
        onCancel={() => setDialog(null)}
      >
        {pairing &&
          (Date.parse(pairing.expiresAt) <= now ? (
            <p role="alert" className="text-sm font-medium text-metric-alert">{ts('pairing.expired')}</p>
          ) : (
            <>
              <div className="flex items-center gap-3 rounded-lg border border-border bg-muted/30 p-3">
                <div className="min-w-0 flex-1">
                  <p className="font-mono text-3xl font-semibold tracking-wider" data-testid="pairing-code">{pairing.code}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {ts('pairing.validUntil', { time: new Date(pairing.expiresAt).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' }) })}
                  </p>
                </div>
                <CopyButton label={ts('pairing.copyCode')} done={copied === pairing.code ? t('copied') : null} onClick={() => void copyText(pairing.code)} />
              </div>
              <Segmented<Target>
                label={ts('pairing.target')}
                value={pairing.target}
                onChange={(target) => setDialog({ ...pairing, target })}
                options={[
                  { value: 'raspberry', label: 'Raspberry' },
                  { value: 'phone', label: ts('pairing.phone') },
                ]}
              />
              {pairing.target === 'raspberry' ? (
                <>
                  <p className="text-sm text-muted-foreground">{ts('pairing.raspberryHint')}</p>
                  <div className="flex items-start gap-3 rounded-lg border border-border bg-muted/30 p-3">
                    <code className="min-w-0 flex-1 break-all text-sm" data-testid="pairing-command">{pairing.command}</code>
                    <CopyButton label={ts('pairing.copy')} done={copied === pairing.command ? t('copied') : null} onClick={() => void copyText(pairing.command)} />
                  </div>
                </>
              ) : (
                <>
                  <p className="text-sm text-muted-foreground">{ts('pairing.phoneHint')}</p>
                  <div className="flex flex-wrap justify-end gap-2">
                    <Button asChild variant="outline">
                      <a href={APK_PATH} download>
                        <Download size={16} aria-hidden /> {ts('pairing.download')}
                      </a>
                    </Button>
                    {pairing.android && (
                      <Button type="button" onClick={() => (window.location.href = appLink(pairing.code))}>
                        {ts('pairing.openApp')}
                      </Button>
                    )}
                  </div>
                </>
              )}
              <p role="status" className="flex items-center gap-2 text-sm">
                <Loader2 size={16} className="animate-spin text-muted-foreground" aria-hidden /> {ts('pairing.waiting')}
              </p>
            </>
          ))}
      </ConfirmDialog>
    </SettingsGrid>
  );
}
