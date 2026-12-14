'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useTranslations } from 'next-intl';
import { Bluetooth, Heart } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { chooseHeartRateDevice, hasBluetooth, listenHeartRate, type HeartRateDevice } from '@/lib/bluetooth/device';
import { isUsable, median, parseHeartRate } from '@/lib/bluetooth/heart-rate';

/** Segundos con lecturas válidas que hacen falta. */
export const MEASURE_SECONDS = 30;
/** Sin ninguna lectura válida durante este tiempo, se avisa. */
export const NO_SIGNAL_SECONDS = 10;

export interface SensorResult {
  value: number;
  /** Nombre con el que se anuncia el aparato. */
  name: string;
}

type Problem = 'failed' | 'lost';

const subscribe = () => () => {};

/**
 * Botón «Medir con Bluetooth» y su ventana: pulso en directo y, a los 30 segundos de buena
 * señal, la mediana. No sale donde el navegador no tiene Bluetooth.
 */
export function MeasurePulse({ onResult }: { onResult: (result: SensorResult) => void }) {
  const t = useTranslations('Sensor');
  const available = useSyncExternalStore(subscribe, hasBluetooth, () => false);
  const [device, setDevice] = useState<HeartRateDevice | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [bpm, setBpm] = useState<number | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [silent, setSilent] = useState(0);
  const [touching, setTouching] = useState(true);
  const [problem, setProblem] = useState<Problem | null>(null);
  const done = useRef(onResult);
  useEffect(() => {
    done.current = onResult;
  });

  const restart = () => {
    setBpm(null);
    setSeconds(0);
    setSilent(0);
    setTouching(true);
    setProblem(null);
    setAttempt((n) => n + 1);
  };

  async function choose() {
    let chosen: HeartRateDevice;
    try {
      chosen = await chooseHeartRateDevice();
    } catch {
      // Lista cerrada sin elegir ningún aparato.
      return;
    }
    restart();
    setDevice(chosen);
  }

  useEffect(() => {
    if (!device) return;
    let stop: (() => void) | undefined;
    let closed = false;
    const values: number[] = [];
    let fresh = false;
    let counted = 0;
    let quiet = 0;

    const end = () => {
      closed = true;
      clearInterval(timer);
      stop?.();
    };
    // Cada segundo: cuenta si ha llegado alguna lectura válida desde el anterior.
    const timer = setInterval(() => {
      if (fresh) {
        fresh = false;
        quiet = 0;
        counted += 1;
        setSeconds(counted);
      } else {
        quiet += 1;
      }
      setSilent(quiet);
      if (counted < MEASURE_SECONDS) return;
      end();
      setDevice(null);
      done.current({ value: median(values), name: (device.name || 'Bluetooth').slice(0, 60) });
    }, 1000);

    listenHeartRate(
      device,
      (data) => {
        const reading = parseHeartRate(data);
        if (!reading) return;
        setTouching(reading.contact !== false);
        if (!isUsable(reading)) return setBpm(null);
        values.push(reading.bpm);
        fresh = true;
        setBpm(reading.bpm);
      },
      () => {
        end();
        setProblem('lost');
      },
    ).then(
      (disconnect) => {
        // Cerrada mientras conectaba: se desconecta ya.
        if (closed) disconnect();
        else stop = disconnect;
      },
      () => {
        if (closed) return;
        end();
        setProblem('failed');
      },
    );
    return end;
  }, [device, attempt]);

  if (!available) return null;

  const status = problem
    ? t(problem)
    : !touching
      ? t('noContact')
      : silent >= NO_SIGNAL_SECONDS
        ? t('noSignal')
        : bpm === null
          ? t('connecting')
          : t('keepStill', { seconds: MEASURE_SECONDS - seconds });

  return (
    <>
      <Button type="button" variant="outline" className="mr-auto h-auto self-stretch rounded-xl px-4 font-bold"
        aria-label={t('measure')}
        title={t('measure')}
        onClick={choose}
      >
        <Bluetooth size={18} /> {t('measureShort')}
      </Button>
      <ConfirmDialog
        open={device !== null}
        icon={<Bluetooth size={22} />}
        title={t('title')}
        confirmLabel={problem ? t('retry') : undefined}
        cancelLabel={t('cancel')}
        onConfirm={restart}
        onCancel={() => setDevice(null)}
      >
        <div className="flex flex-col items-center gap-2 text-center">
          <p className="flex items-center gap-2 text-5xl font-bold tabular-nums text-foreground" data-testid="live-pulse">
            <Heart size={28} className={bpm !== null && !problem ? 'animate-pulse text-metric-alert' : 'text-muted-foreground'} />
            {bpm ?? '—'}
          </p>
          <p role="status" className="min-h-10 text-sm text-muted-foreground">
            {status}
          </p>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
            <div
              className="h-full bg-primary transition-[width] duration-200"
              style={{ width: `${(seconds / MEASURE_SECONDS) * 100}%` }}
            />
          </div>
        </div>
      </ConfirmDialog>
    </>
  );
}
