import { useEffect, useRef, useState } from 'react';
import { PasswordInput } from '@/components/ui/password-input';
import { useTranslations } from 'next-intl';
import { Check, Download, Link2, Loader2, Usb } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { BoardLostError, chooseBoardPort, hasSerial, openBoard, type Board, type BoardPort } from '@/lib/esp32/board';
import { InstallError, installProgram } from '@/lib/esp32/install';
import { BASE_ICONS } from './SoftwareStatus';

/** Lo que tarda en contestar una placa que ya lleva el programa, contando con que se reinicie al abrir el puerto. */
const LOOK_MS = 8_000;
/** Recién grabada, la primera vez prepara su memoria. */
const FIRST_START_MS = 60_000;
/** Con una wifi ya guardada, lo que se le deja para conectarse sola. */
const KNOWN_WIFI_MS = 40_000;

const STEPS = ['program', 'wifi', 'pair'] as const;
type Problem = InstallError['reason'] | 'port' | 'silent' | 'lost' | 'pair';
type State = {
  step: (typeof STEPS)[number];
  /** Grabando, cuánto lleva. */
  percent?: number;
  /** En la wifi: se le está pidiendo cuál. */
  asking?: boolean;
  /** La wifi escrita no ha ido bien. */
  refused?: boolean;
  problem?: Problem;
};

/**
 * Preparar una ESP32 desde el navegador, con la placa en el cable USB: grabarle el programa, ponerle la
 * wifi y enlazarla. Se salta lo que ya tenga. `getCode` da un código que valga (con `fresh`, uno sin
 * estrenar); null si no se ha podido. `onAnswer`: lo que dice la placa al enlazarla (la contraseña de su red,
 * o vacío). `done`: ya sale en la lista.
 */
export function Esp32Setup({ relink, done, onStart, onAnswer, getCode }: {
  relink: boolean;
  done: boolean;
  onStart: () => void;
  onAnswer: (password: string) => void;
  getCode: (fresh: boolean) => Promise<string | null>;
}) {
  const t = useTranslations('Devices.software.esp32');
  const [state, setState] = useState<State | null>(null);
  const [ssid, setSsid] = useState('');
  const [password, setPassword] = useState('');
  const board = useRef<Board | null>(null);
  const abort = useRef<AbortController | null>(null);
  /** Ya se le ha dado un código a la placa: puede estar gastado. */
  const tried = useRef(false);

  // Al cerrar la ventana se suelta el puerto, esté como esté.
  useEffect(() => () => {
    abort.current?.abort();
    void board.current?.close();
  }, []);

  const connect = async (port: BoardPort, signal: AbortSignal) => {
    const next = await openBoard(port);
    board.current = next;
    if (signal.aborted) {
      await next.close();
      signal.throwIfAborted();
    }
    return next;
  };

  /** Hace un paso y, si falla, lo dice; con la ventana ya cerrada, nada. */
  const attempt = async (step: State['step'], signal: AbortSignal, action: () => Promise<void>) => {
    try {
      await action();
    } catch (error) {
      if (signal.aborted) return;
      const problem = error instanceof InstallError ? error.reason : error instanceof BoardLostError ? 'lost' : 'port';
      setState((current) => ({ step: current?.step ?? step, problem }));
      await board.current?.close();
    }
  };

  const pair = async (current: Board, signal: AbortSignal) => {
    setState({ step: 'pair' });
    const code = await getCode(tried.current);
    tried.current = true;
    signal.throwIfAborted();
    const answer = code ? await current.pair(code) : null;
    signal.throwIfAborted();
    if (answer) onAnswer(answer.password);
    // Enlazada, la ventana la cierra quien espera a que salga en la lista.
    if (!answer?.paired) setState({ step: 'pair', problem: 'pair' });
    await current.close();
  };

  const start = async () => {
    const { signal } = (abort.current = new AbortController());
    let port: BoardPort;
    try {
      port = await chooseBoardPort();
    } catch {
      return; // no ha elegido ninguna
    }
    if (signal.aborted) return;
    onStart();
    setState({ step: 'program' });
    await attempt('program', signal, async () => {
      let current = await connect(port, signal);
      let status = await current.status(LOOK_MS);
      signal.throwIfAborted();
      if (!status) {
        await current.close();
        setState({ step: 'program', percent: 0 });
        await installProgram(port, (percent) => setState({ step: 'program', percent }), signal);
        setState({ step: 'program', percent: 100 });
        current = await connect(port, signal);
        status = await current.status(FIRST_START_MS);
        signal.throwIfAborted();
        if (!status) {
          setState({ step: 'program', problem: 'silent' });
          return current.close();
        }
      }
      setState({ step: 'wifi' });
      const limit = Date.now() + KNOWN_WIFI_MS;
      while (status?.known && !status.online && Date.now() < limit) {
        await new Promise((resolve) => setTimeout(resolve, 2_000));
        signal.throwIfAborted();
        status = await current.status(LOOK_MS);
      }
      if (status?.online) return pair(current, signal);
      setState({ step: 'wifi', asking: true });
    });
  };

  const join = async () => {
    const current = board.current;
    const signal = abort.current?.signal;
    if (!current || !signal || !ssid.trim()) return;
    setState({ step: 'wifi' });
    await attempt('wifi', signal, async () => {
      const joined = await current.join(ssid.trim(), password);
      signal.throwIfAborted();
      if (joined) return pair(current, signal);
      setState({ step: 'wifi', asking: true, refused: true });
    });
  };

  const busy = (text: string) => (
    <p role="status" className="flex items-center gap-2 text-sm">
      <Loader2 size={16} className="shrink-0 animate-spin text-muted-foreground" aria-hidden /> {text}
    </p>
  );

  // El campo va dentro del formulario de la ventana: Enter es de la wifi, no de ella.
  const onEnter = (e: React.KeyboardEvent) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    void join();
  };

  const wifiForm = (refused: boolean) => (
    <>
      <p className="text-sm text-muted-foreground">{t('wifiHint')}</p>
      <div className="space-y-2">
        <Label htmlFor="esp32-ssid">{t('ssid')}</Label>
        <Input id="esp32-ssid" value={ssid} maxLength={32} autoFocus autoComplete="off" autoCapitalize="none" spellCheck={false} onKeyDown={onEnter} onChange={(e) => setSsid(e.target.value)} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="esp32-password">{t('password')}</Label>
        <PasswordInput
          id="esp32-password"
          value={password}
          maxLength={63}
          autoComplete="off"
          aria-invalid={refused}
          aria-describedby={refused ? 'esp32-refused' : undefined}
          className={refused ? 'border-metric-alert' : undefined}
          onKeyDown={onEnter}
          onChange={(e) => setPassword(e.target.value)}
        />
        {refused && <p id="esp32-refused" role="alert" className="text-sm font-medium text-metric-alert">{t('refused')}</p>}
      </div>
      <div className="flex justify-end">
        <Button type="button" disabled={!ssid.trim()} onClick={() => void join()}>{t('join')}</Button>
      </div>
    </>
  );

  const detail = ({ step, percent, asking, refused, problem }: State) => {
    if (problem) {
      return (
        <>
          <p role="alert" className="text-sm font-medium text-metric-alert">{t(`problems.${problem}`)}</p>
          <div className="flex justify-end">
            <Button type="button" onClick={() => void start()}>{t('retry')}</Button>
          </div>
        </>
      );
    }
    if (step === 'pair') return busy(t('pairing'));
    if (step === 'wifi') return asking ? wifiForm(!!refused) : busy(t('joining'));
    if (percent === undefined) return busy(t('looking'));
    if (percent === 100) return busy(t('starting'));
    return (
      <div className="flex items-center gap-3">
        <div role="progressbar" aria-label={t('steps.program')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} className="h-2 flex-1 overflow-hidden rounded bg-muted">
          <div className="h-full bg-primary transition-[width] duration-200" style={{ width: `${percent}%` }} />
        </div>
        <span className="text-sm tabular-nums">{percent} %</span>
      </div>
    );
  };

  const steps = (current: State) => (
    <ol className="space-y-3 pt-1">
      {STEPS.map((step, index) => {
        const at = done ? STEPS.length : STEPS.indexOf(current.step);
        const active = index === at;
        return (
          <li key={step} aria-current={active ? 'step' : undefined} className="flex gap-3 text-sm">
            <span
              aria-hidden
              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-xs font-semibold ${
                active ? 'bg-primary text-primary-foreground' : index < at ? 'text-metric-stable' : 'border border-border text-muted-foreground'
              }`}
            >
              {index < at ? <Check size={16} /> : index + 1}
            </span>
            <div className="min-w-0 flex-1 space-y-3">
              <p className={active ? 'font-semibold' : 'text-muted-foreground'}>{t(index < at ? `done.${step}` : `steps.${step}`)}</p>
              {active && detail(current)}
            </div>
          </li>
        );
      })}
    </ol>
  );

  // Al volver a enlazar hay dos maneras: se dice que esta es la del cable.
  const usable = hasSerial();
  const Icon = relink && usable ? Usb : BASE_ICONS.esp32;
  const title = t(relink && usable ? 'cableTitle' : 'title');
  const intro = usable ? 'connect' : 'computerOnly';
  return (
    <section aria-label={title} className="space-y-2 rounded-xl border border-border bg-muted/30 px-4 py-3">
      <h3 className="flex items-center gap-2 text-sm font-semibold">
        <Icon size={16} aria-hidden className="shrink-0 text-muted-foreground" /> {title}
      </h3>
      <p className="text-sm text-muted-foreground">{t(done ? 'unplug' : !state ? intro : state.percent === undefined || state.problem ? 'keepPlugged' : 'keepOpen')}</p>
      {state ? steps(state) : usable && (
        <div className="flex justify-end">
          <Button type="button" className="gap-2" onClick={() => void start()}>
            {relink ? <Link2 size={16} aria-hidden /> : <Download size={16} aria-hidden />} {t(relink ? 'link' : 'install')}
          </Button>
        </div>
      )}
    </section>
  );
}
