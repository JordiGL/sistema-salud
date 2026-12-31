'use client';

import { DELETE_BUTTON } from '@/components/ui/row-actions';
import { useEffect, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Activity, Bluetooth, CircuitBoard, Download, Link2, Loader2, Pencil, Plus, Power, RefreshCw, Router, Save, Settings as SettingsIcon, Smartphone, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Input } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import { Switch } from '@/components/ui/switch';
import { SettingsCard, SettingsColumn, SettingsGrid, SettingsRows, StepperRow } from '@/components/settings/settings-card';
import { useAbility } from '@/components/profiles/use-ability';
import { useIsTouch } from '@/hooks/useMediaQuery';
import { ApiError, deviceApi, type Device, type DeviceCommandKind, type DeviceOptions, type Peripheral } from '@/lib/api';
import { hasSerial } from '@/lib/esp32/board';
import { ago, isOffline } from './last-seen';
import { AddPeripheralDialog } from './AddPeripheralDialog';
import { CodeRow, CopyButton } from './CopyBox';
import { Esp32Setup } from './Esp32Setup';
import { PeripheralList } from './PeripheralList';
import { BASE_PAGE, BoardLabel, PhoneSteps } from './PhoneSteps';
import { RaspberrySteps } from './RaspberrySteps';
import { BASE_ICONS, baseKind, useLastOrderText, useSoftwareText } from './SoftwareStatus';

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
/** Lo que le tiene que quedar a un código para dárselo a una placa. */
const CODE_MARGIN_MS = 60_000;
/** Lo que tarda la base en ver la petición (2 min) más lo que deja su red abierta (10): después ya está cerrada. */
const NETWORK_OPEN_MS = 12 * 60_000;
/** La página de opciones de la base, dentro de su propia red. */
/** La app de Android (MEJORAS-31). */
const APK_PATH = '/movil/vitalai.apk';

/** Qué va a hacer de base: solo cambia las instrucciones, el código es el mismo. */
type Target = 'board' | 'phone';

/** Fila de la ventana de enlazar: el nombre a la izquierda y lo elegido a la derecha. */
const ROW = 'flex min-h-[52px] items-center justify-between gap-4 px-4 py-2';
/** Todas igual de anchas: el campo y el selector empiezan en el mismo sitio. */
const ROW_LABEL = 'w-14 shrink-0 text-sm font-medium';

const isAndroid = () => /android/i.test(navigator.userAgent);

/** Enlace que abre solo nuestra app con el código puesto; sin ella instalada, la descarga. */
const appLink = (code: string) =>
  `intent://pair?code=${encodeURIComponent(code)}#Intent;scheme=vitalai;package=cat.vitalai.movil;` +
  `S.browser_fallback_url=${encodeURIComponent(window.location.origin + APK_PATH)};end`;

type Data = { devices: Device[]; options: DeviceOptions };

/** Un código pedido y lo que había entonces, para saber cuándo se ha usado. */
type Issued = { code: string; expiresAt: string; command: string; name: string; known: string[]; before?: Device };

/** Ventana abierta: añadir, cambiar el nombre, revocar o enseñar el token. */
type Dialog =
  | { type: 'rename'; device: Device }
  | { type: 'revoke'; device: Device }
  // Una base nueva o, con `device`, volver a enlazar esa. El código sale en la misma ventana.
  // `esp32`: se está preparando una por el cable y no hace falta nada más. `password`: la de su red, cuando la
  // dice al enlazarse (vacía en una sin actualizar). `linked`: ya está, y se enseña esa contraseña.
  | { type: 'pairing'; device?: Device; target: Target; android: boolean; issued?: Issued; esp32?: boolean; password?: string; linked?: boolean }
  | { type: 'typed'; device: Device }
  | { type: 'options'; device: Device }
  | { type: 'software'; device: Device }
  | { type: 'restart'; device: Device }
  | { type: 'remove'; device: Device; peripheral: Peripheral }
  | null;

/** Si ya se ha canjeado el código: hay una base nueva o, al volver a enlazar, la misma con otro enlace. */
const isPaired = ({ before, known }: Issued, devices: Device[]) =>
  before
    ? devices.some((d) => d.id === before.id && d.linkId !== before.linkId)
    : devices.some((d) => !known.includes(d.id));

async function fetchData(): Promise<Data> {
  const [devices, options] = await Promise.all([deviceApi.list(), deviceApi.getOptions()]);
  return { devices, options };
}

/** Bases en casa del perfil abierto: cuáles hay, cómo vigilan y la pausa de avisos. */
export function DeviceSettings() {
  const t = useTranslations('Devices');
  const ts = useTranslations('Devices.software');
  const softwareText = useSoftwareText();
  const lastOrderText = useLastOrderText();
  const locale = useLocale();
  const canEdit = useAbility().can('update', 'Device');
  const touch = useIsTouch();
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
  const pairingKind = pairing?.device ? baseKind(pairing.device) : 'unknown';
  /** Al volver a enlazar una base que ya ha dicho qué es, no hace falta preguntarlo. */
  const asksType = pairingKind === 'unknown';
  const linked = !!pairing?.linked;
  const issued = pairing?.issued && !linked && Date.parse(pairing.issued.expiresAt) > now ? pairing.issued : null;
  /** Mientras se prepara por el cable, el código ni se enseña. */
  const esp32 = !!pairing?.esp32;
  /** Volver a enlazar una ESP32: por el cable (si el navegador puede) o desde un móvil. */
  const relinksEsp32 = pairingKind === 'esp32';
  /** Con un móvil se enlaza la base que ya sabe hacerlo; una nueva, donde no se puede usar el cable. */
  const phonePassword = pairing?.device?.software?.networkPassword;
  const byPhone = pairing?.target === 'board' && (pairing.device ? !!phonePassword : !hasSerial());
  const creating = !asksType && !esp32 && busy && !issued;
  /** El nombre ya elegido de una base nueva: con el código creado no se cambia. */
  const chosenName = (esp32 ? pairing?.issued : issued)?.name;
  const pairingNow = useRef(pairing);
  useEffect(() => {
    pairingNow.current = pairing;
  });
  useEffect(() => {
    if (!issued) return;
    const timer = setInterval(() => {
      void fetchData()
        .then((next) => {
          if (!isPaired(issued, next.devices)) return;
          setData(next);
          // Una nueva, por el cable: antes de cerrar se enseña la contraseña de su red, para la etiqueta.
          const { esp32, device, password } = pairingNow.current ?? {};
          if (esp32 && !device && password === undefined) return; // la placa aún no ha contestado
          if (esp32 && !device && password) {
            setDialog((current) => (current?.type === 'pairing' ? { ...current, linked: true } : current));
            return;
          }
          setDialog(null);
          toast.success(ts('pairing.done', { name: issued.name }));
        })
        .catch(() => {});
    }, PAIRING_POLL_MS);
    return () => clearInterval(timer);
  }, [issued, ts]);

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
  const time = (iso: string) => new Date(iso).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
  /** Hasta cuándo tiene la base abierta su red, si se le ha pedido. */
  const openUntil = ({ wifiRequest }: Device) => {
    const until = wifiRequest ? Date.parse(wifiRequest.at) + NETWORK_OPEN_MS : 0;
    return until > now ? new Date(until).toISOString() : null;
  };
  const options = draft ?? data.options;
  const dirty = JSON.stringify(options) !== JSON.stringify(data.options);

  /** Hace el cambio y avisa si falla. */
  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    try {
      await action();
    } catch (error) {
      console.error(error);
      toast.error(t(error instanceof ApiError && error.message === 'NAME_IN_USE' ? 'nameInUse' : 'error'));
    } finally {
      setBusy(false);
    }
  };

  const open = (next: Dialog) => {
    setName(next?.type === 'rename' ? next.device.name : '');
    setDialog(next);
  };

  const openPairing = (device?: Device) => {
    const android = isAndroid();
    const kind = device ? baseKind(device) : 'unknown';
    const phone = kind === 'unknown' ? android : kind === 'phone';
    open({ type: 'pairing', device, target: phone ? 'phone' : 'board', android });
    // Sin nada que elegir, el código sale ya: la base sigue con su enlace hasta que alguien lo use.
    if (kind !== 'unknown') void askCode(device);
  };

  /** Pide el código, para una base nueva o para una que ya existe, y lo enseña en la misma ventana. */
  const askCode = async (device?: Device) => {
    let created: Issued | null = null;
    await run(async () => {
      const [{ code, expiresAt }, { apiUrl }] = await Promise.all([
        device ? deviceApi.relink(device.id) : deviceApi.createPairing(name.trim()),
        fetch('/api/base-url', { cache: 'no-store' }).then((r) => r.json() as Promise<{ apiUrl: string }>),
      ]);
      const command = `curl -fsSL ${window.location.origin}/base/instalar.sh | sh -s -- ${code} ${apiUrl}`;
      const next: Issued = { code, expiresAt, command, name: device?.name ?? name.trim(), known: data.devices.map((d) => d.id), before: device && latest(device) };
      setDialog((current) => (current?.type === 'pairing' && current.device?.id === device?.id ? { ...current, issued: next } : current));
      created = next;
    });
    return created as Issued | null;
  };

  /** El código a la vista, si aún le queda un rato, o uno nuevo (con `fresh`, siempre). */
  const codeForBoard = async (fresh: boolean) => {
    const shown = pairing?.issued;
    if (!fresh && shown && Date.parse(shown.expiresAt) - Date.now() > CODE_MARGIN_MS) return shown.code;
    return (await askCode(pairing?.device))?.code ?? null;
  };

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

  const requestWifi = (id: string, again = false) =>
    run(async () => {
      try {
        const wifiRequest = await deviceApi.requestWifi(id);
        setData((current) => current && { ...current, devices: current.devices.map((d) => (d.id === id ? { ...d, wifiRequest } : d)) });
        if (again) toast.success(t('options.reopened'));
      } catch (error) {
        setDialog(null);
        throw error;
      }
    });

  /** Enseña el código y, si no lo estaba ya, le pide a la base que abra su red. */
  const openOptions = (device: Device) => {
    open({ type: 'options', device });
    if (!openUntil(device)) void requestWifi(device.id);
  };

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

  // Otra base con ese nombre: se dice al escribirlo, sin esperar a la API (que también lo comprueba).
  const renamedId = dialog?.type === 'rename' ? dialog.device.id : null;
  const nameInUse = data.devices.some((d) => d.id !== renamedId && d.name.toLowerCase() === name.trim().toLowerCase());
  const nameProblem = nameInUse && (
    <p id="base-name-problem" role="alert" className="text-sm font-medium text-metric-alert">{t('nameInUse')}</p>
  );
  const nameProps = {
    autoFocus: true,
    value: name,
    maxLength: 60,
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setName(e.target.value),
    placeholder: t('namePlaceholder'),
    'aria-label': t('name'),
    'aria-invalid': nameInUse || undefined,
    'aria-describedby': nameInUse ? 'base-name-problem' : undefined,
  };

  const changePairing = (change: Partial<Extract<Dialog, { type: 'pairing' }>>) =>
    setDialog((current) => (current?.type === 'pairing' ? { ...current, ...change } : current));
  /** La ESP32 por el cable. */
  const setup = (
    <Esp32Setup relink={relinksEsp32} done={linked} onStart={() => changePairing({ esp32: true })} onAnswer={(password) => changePairing({ password })} getCode={codeForBoard} />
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
              <Button onClick={() => openPairing()} className="gap-2">
                <Plus size={16} /> {t('newBase')}
              </Button>
            )
          }
        >
        {data.devices.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('empty')}</p>
        ) : (
          <ul aria-label={t('title')} className="space-y-3">
            {data.devices.map((device) => {
              const kind = baseKind(device);
              const KindIcon = BASE_ICONS[kind];
              const status = softwareText(device);
              return (
              <li key={device.id} className="rounded-xl border border-border bg-muted/30">
                <div className="flex flex-wrap items-start gap-3 p-4">
                  {/* En el móvil, los botones bajan a su fila antes de dejar el texto en una columna estrecha. */}
                  <div className="min-w-0 flex-1 basis-44">
                    <p className="flex items-center gap-1.5 font-medium">
                      {/* Quien solo mira no sabe qué es cada base: sin icono antes que uno equivocado. */}
                      {canEdit && <KindIcon size={16} aria-hidden className="shrink-0 text-muted-foreground" />}
                      <span className="truncate">{device.name}</span>
                    </p>
                    <p className={`text-xs ${isOffline(device.lastSeenAt) ? 'text-metric-alert' : 'text-muted-foreground'}`}>
                      {device.lastSeenAt ? t('lastSeen', { when: ago(device.lastSeenAt, locale) }) : t('never')}
                      {device.lastReadingAt && ` · ${t('lastReading', { when: ago(device.lastReadingAt, locale) })}`}
                    </p>
                    {canEdit && kind !== 'unknown' && (
                      <p className={`text-xs ${status?.problem ? 'font-medium text-metric-alert' : 'text-muted-foreground'}`}>
                        {[ts(`pairing.${kind}`), status?.text].filter(Boolean).join(' · ')}
                      </p>
                    )}
                  </div>
                  {canEdit && (
                    <div className="-my-1 ml-auto flex shrink-0 gap-1">
                      {device.wifiCode && device.software?.platform !== 'android' && (
                        <Button size="icon" className="h-8 w-8" aria-label={t('options.baseOptions', { name: device.name })} title={t('options.baseOptions', { name: device.name })} aria-haspopup="dialog" disabled={busy} onClick={() => openOptions(device)}>
                          <SettingsIcon size={16} />
                        </Button>
                      )}
                      {device.software?.platform === 'android' ? (
                        <Button asChild size="icon" className="h-8 w-8">
                          <a href={APK_PATH} download aria-label={ts('pairing.download')} title={ts('pairing.download')}>
                            <Download size={16} aria-hidden />
                          </a>
                        </Button>
                      ) : (
                        <>
                        <Button size="icon" className="h-8 w-8" aria-label={ts('open', { name: device.name })} title={ts('open', { name: device.name })} aria-haspopup="dialog" onClick={() => open({ type: 'software', device })}>
                          <RefreshCw size={16} />
                        </Button>
                        <Button size="icon" className="h-8 w-8" aria-label={ts('restartOpen', { name: device.name })} title={ts('restartOpen', { name: device.name })} aria-haspopup="dialog" onClick={() => open({ type: 'restart', device })}>
                          <Power size={16} />
                        </Button>
                        </>
                      )}
                      <Button size="icon" className="h-8 w-8" aria-label={ts('relink.open', { name: device.name })} title={ts('relink.open', { name: device.name })} aria-haspopup="dialog" onClick={() => openPairing(device)}>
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
                {openUntil(device) && (
                  <section aria-label={t('options.panelTitle')} className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-border px-4 py-3">
                    <SettingsIcon size={18} aria-hidden className="shrink-0 text-primary" />
                    <div className="min-w-32 flex-1">
                      <h3 className="text-sm font-medium">{t('options.panelTitle')}</h3>
                      <p className="text-xs text-muted-foreground">{t('options.openUntil', { time: time(openUntil(device)!) })}</p>
                    </div>
                    <Button size="sm" className="ml-auto" aria-haspopup="dialog" onClick={() => openOptions(device)}>{t('options.showCode')}</Button>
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
              );
            })}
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
        // Siempre: la base cierra su red al usarla y aquí no se sabe.
        confirmLabel={dialog?.type === 'options' ? t('options.reopen') : undefined}
        confirmDisabled={busy}
        cancelLabel={t('close')}
        onConfirm={() => dialog?.type === 'options' && requestWifi(dialog.device.id, true)}
        onCancel={() => setDialog(null)}
      >
        {dialog?.type === 'options' && dialog.device.wifiCode && (
          <>
            <SettingsRows>
              <CodeRow code={dialog.device.wifiCode} testId="options-code">
                <CopyButton label={t('options.copyPassword')} done={copied === dialog.device.wifiCode ? t('copied') : null} onClick={() => void copyText(dialog.device.wifiCode!)} />
              </CodeRow>
              <ol className="space-y-2.5 px-4 py-3 text-sm">
                {(['step1', 'step2'] as const).map((step, index) => (
                  <li key={step} className="flex gap-3">
                    <span aria-hidden className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-muted text-xs font-semibold">{index + 1}</span>
                    <span className="min-w-0">
                      {t.rich(`options.${step}`, {
                        b: (chunks) => <strong className="font-semibold">{chunks}</strong>,
                        url: (chunks) => (
                          <a href={BASE_PAGE} target="_blank" rel="noopener noreferrer" className="whitespace-nowrap rounded-sm font-mono font-semibold underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                            {chunks}
                          </a>
                        ),
                      })}
                    </span>
                  </li>
                ))}
              </ol>
            </SettingsRows>
            <p className="text-sm text-muted-foreground">{t('options.intro')}</p>
          </>
        )}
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
        open={dialog?.type === 'rename'}
        icon={<Pencil size={22} />}
        title={t('rename')}
        confirmLabel={t('save')}
        cancelLabel={t('cancel')}
        confirmDisabled={!name.trim() || nameInUse || busy}
        asForm
        onConfirm={() => dialog?.type === 'rename' && rename(dialog.device.id)}
        onCancel={() => setDialog(null)}
      >
        <Input {...nameProps} />
        {nameProblem}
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
        open={!!pairing}
        icon={pairing?.device ? <Link2 size={22} /> : <Router size={22} />}
        title={pairing?.device ? ts('relink.open', { name: pairing.device.name }) : t('addTitle')}
        description={pairing?.device && ts('relink.warning')}
        confirmLabel={issued || creating || esp32 ? undefined : ts('pairing.create')}
        cancelLabel={linked ? t('close') : esp32 ? t('cancel') : issued || creating ? t('close') : t('cancel')}
        confirmDisabled={busy || !!issued || esp32 || (!pairing?.device && (!name.trim() || nameInUse))}
        asForm={!pairing?.device}
        // Con el dedo, el teclado taparía el selector nada más abrir: sale al tocar el nombre.
        noAutoFocus={touch && !pairing?.device}
        onConfirm={() => askCode(pairing?.device)}
        onCancel={() => setDialog(null)}
      >
        {pairing && (asksType || creating || esp32 || relinksEsp32 || pairing.issued) && (
          <>
            {/* Sin poder usar el cable sobra, salvo que esa placa aún no sepa enlazarse con un móvil: entonces dice qué hace falta. */}
            {relinksEsp32 && (esp32 || hasSerial() || !byPhone) && setup}
            {/* Todo en un bloque, como las filas de Opciones: lo elegido y, después, el código. */}
            {(asksType || (issued && !esp32)) && (
              <SettingsRows>
                {!pairing.device && (chosenName ? (
                  <div className={ROW}>
                    <span className={ROW_LABEL}>{ts('pairing.name')}</span>
                    <span className="min-w-0 truncate text-sm text-muted-foreground">{chosenName}</span>
                  </div>
                ) : (
                  <label className={ROW}>
                    <span className={ROW_LABEL}>{ts('pairing.name')}</span>
                    <Input
                      {...nameProps}
                      autoFocus={!touch}
                      // Sin borde ni azul de foco, para que sea parte de la fila: basta con el fondo y el cursor.
                      className="-mr-2 min-w-0 flex-1 rounded-lg border-0 bg-muted focus-visible:ring-0 focus-visible:ring-offset-0 dark:bg-background"
                    />
                  </label>
                ))}
                {asksType && (
                  <div className={ROW}>
                    <span className={ROW_LABEL}>{ts('pairing.target')}</span>
                    {esp32 ? (
                      <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
                        <BASE_ICONS.esp32 size={16} aria-hidden /> {ts('pairing.esp32')}
                      </span>
                    ) : issued ? (
                      <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
                        {pairing.target === 'phone' ? <Smartphone size={16} aria-hidden /> : <CircuitBoard size={16} aria-hidden />}
                        {ts(`pairing.${pairing.target}`)}
                      </span>
                    ) : (
                      <Segmented<Target>
                        className="-mr-2 min-w-0 flex-1"
                        optionClassName="text-sm"
                        label={ts('pairing.target')}
                        value={pairing.target}
                        onChange={(target) => setDialog({ ...pairing, target })}
                        options={[
                          { value: 'board', label: <><CircuitBoard size={16} aria-hidden /> {ts('pairing.board')}</> },
                          { value: 'phone', label: <><Smartphone size={16} aria-hidden /> {ts('pairing.phone')}</> },
                        ]}
                      />
                    )}
                  </div>
                )}
                {issued && !esp32 && (
                  <CodeRow code={issued.code} testId="pairing-code" note={ts('pairing.validUntil', { time: time(issued.expiresAt) })}>
                    {/* El botón que tenía el foco («Crear código») acaba de desaparecer. */}
                    <CopyButton autoFocus label={ts('pairing.copyCode')} done={copied === issued.code ? t('copied') : null} onClick={() => void copyText(issued.code)} />
                  </CodeRow>
                )}
              </SettingsRows>
            )}
            {!esp32 && !relinksEsp32 && issued && pairing.target === 'board' && (
              <RaspberrySteps command={issued.command} copied={copied} onCopy={(text) => void copyText(text)} />
            )}
            {!relinksEsp32 && (esp32 || (issued && pairing.target === 'board' && pairingKind !== 'raspberry')) && setup}
            {linked && <BoardLabel password={pairing.password!} copied={copied} onCopy={(text) => void copyText(text)} />}
            {!esp32 && issued && byPhone && <PhoneSteps password={phonePassword} copied={copied} onCopy={(text) => void copyText(text)} />}
            {!pairing.device && !issued && !esp32 && nameProblem}
            {creating && (
              <p role="status" className="flex items-center gap-2 text-sm">
                <Loader2 size={16} className="animate-spin text-muted-foreground" aria-hidden /> {ts('pairing.creating')}
              </p>
            )}
            {pairing.issued && !issued && !creating && !esp32 && (
              <p role="alert" className="text-sm font-medium text-metric-alert">{ts('pairing.expired')}</p>
            )}
            {issued && !esp32 && (
              <>
                {pairing.target === 'phone' && (
                  <>
                    <p className="text-sm text-muted-foreground">{ts('pairing.phoneHint')}</p>
                    <div className="flex flex-wrap justify-end gap-2">
                      <Button asChild variant="outline">
                        <a href={APK_PATH} download>
                          <Download size={16} aria-hidden /> {ts('pairing.download')}
                        </a>
                      </Button>
                      {pairing.android && (
                        <Button type="button" onClick={() => (window.location.href = appLink(issued.code))}>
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
            )}
          </>
        )}
      </ConfirmDialog>
    </SettingsGrid>
  );
}
