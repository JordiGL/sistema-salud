'use client';

import { useEffect, useRef, useState } from 'react';
import { Eraser } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface HoldToClearButtonProps {
  /** Se llama cuando el botón se ha mantenido pulsado hasta el final. */
  onComplete: () => void;
  title: string;
  /** Tiempo que hay que mantenerlo pulsado, en milisegundos. */
  durationMs?: number;
}

const STEP_MS = 30;

/** Botón que limpia el formulario al mantenerlo pulsado, para evitar borrados accidentales. */
export function HoldToClearButton({ onComplete, title, durationMs = 400 }: HoldToClearButtonProps) {
  const [progress, setProgress] = useState(0);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const onCompleteRef = useRef(onComplete);
  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  const stop = () => {
    if (intervalRef.current) clearInterval(intervalRef.current);
    intervalRef.current = null;
  };

  const start = (e: React.MouseEvent | React.TouchEvent) => {
    if (e.cancelable) e.preventDefault();
    stop();
    const step = (100 * STEP_MS) / durationMs;
    intervalRef.current = setInterval(() => {
      setProgress(prev => Math.min(prev + step, 100));
    }, STEP_MS);
  };

  const end = () => {
    stop();
    setProgress(prev => (prev >= 100 ? 100 : 0));
  };

  // Al llegar al final: limpia, deja ver la barra llena un momento y reinicia.
  useEffect(() => {
    if (progress < 100) return;
    stop();
    onCompleteRef.current();
    const timer = setTimeout(() => setProgress(0), 500);
    return () => clearTimeout(timer);
  }, [progress]);

  useEffect(() => stop, []);

  return (
    <Button
      type="button"
      variant="outline"
      onMouseDown={start}
      onMouseUp={end}
      onMouseLeave={end}
      onTouchStart={start}
      onTouchEnd={end}
      className="relative overflow-hidden h-auto px-6 py-4 rounded-xl font-bold text-muted-foreground border-dashed border-border bg-background hover:bg-hover hover:text-foreground group select-none"
      title={title}
      aria-label={title}
    >
      <div
        className={`absolute inset-y-0 left-0 transition-all ease-linear duration-75 pointer-events-none ${progress >= 100 ? 'bg-metric-alert/50' : 'bg-metric-alert/30'}`}
        style={{ width: `${progress}%` }}
      />
      <div className="relative z-10 flex items-center gap-2">
        <Eraser size={18} className={`transition-transform duration-700 ${progress > 0 ? 'rotate-12' : ''}`} />
      </div>
    </Button>
  );
}
