'use client';

import { useEffect, useRef } from 'react';
import { useLocale } from 'next-intl';
import { APP_TIME_ZONE } from '@/config/time';
import { eventColor, eventsNear, groupByDay, splitFill, timePosition } from '@/lib/chart-utils';
import type { HealthEvent } from '@/types/metrics';

/** Ancho del eje Y y margen derecho de la gráfica: la franja ocupa lo mismo que el área dibujada. */
export const PLOT_LEFT = 60;
export const PLOT_RIGHT = 30;
/** Distancia a la que un cuadrado se considera señalado; los más juntos salen a la vez. */
const REACH_PX = 12;

interface EventStripProps {
  events: HealthEvent[];
  /** Primer y último instante del eje de fechas. */
  start: number;
  end: number;
  /** Días señalados (AAAA-MM-DD). */
  activeDays: string[];
  onActiveChange: (days: string[]) => void;
  getEventLabel: (type?: string) => string;
}

/**
 * Los eventos, en una franja propia encima de la gráfica: no son mediciones y así su cuadro
 * no se confunde con el de los registros.
 */
export function EventStrip({ events, start, end, activeDays, onActiveChange, getEventLabel }: EventStripProps) {
  const locale = useLocale();
  const track = useRef<HTMLDivElement>(null);
  // Un cuadrado por día: si hay varios eventos, se reparte entre sus colores.
  const positioned = groupByDay(events).map(group => ({ ...group, position: timePosition(group.timestamp, start, end) }));
  const active = positioned.filter(p => activeDays.includes(p.day));
  const open = active.length > 0;

  // En pantallas táctiles no hay "salir con el ratón": se cierra al tocar fuera.
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (!track.current?.contains(e.target as Node)) onActiveChange([]);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open, onActiveChange]);

  const select = (clientX: number) => {
    const box = track.current?.getBoundingClientRect();
    if (!box || box.width === 0) return;
    const days = eventsNear(positioned, (clientX - box.left) / box.width, REACH_PX / box.width).map(p => p.day);
    if (days.join() !== activeDays.join()) onActiveChange(days);
  };

  const anchor = open ? active.reduce((sum, p) => sum + p.position, 0) / active.length : 0;

  return (
    <div className="relative" style={{ paddingLeft: PLOT_LEFT, paddingRight: PLOT_RIGHT }}>
      <div className="rounded-lg bg-muted/50">
        <div
          ref={track}
          data-testid="event-strip"
          className="relative h-7 cursor-pointer"
          onPointerMove={e => select(e.clientX)}
          onPointerDown={e => select(e.clientX)}
          onPointerLeave={e => { if (e.pointerType === 'mouse') onActiveChange([]); }}
        >
          {positioned.map(({ day, events: dayEvents, timestamp, position }) => (
            <button
              key={day}
              type="button"
              data-testid="event-marker"
              aria-label={`${dayEvents.map(e => getEventLabel(e.type)).join(', ')}, ${new Date(timestamp).toLocaleDateString(locale, { timeZone: APP_TIME_ZONE })}`}
              onFocus={() => onActiveChange([day])}
              onBlur={() => onActiveChange([])}
              className={`absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-[3px] ring-1 ring-card transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                activeDays.includes(day) ? 'z-10 scale-150' : ''
              }`}
              style={{ left: `${position * 100}%`, background: splitFill(dayEvents.map(e => eventColor(e.type))) }}
            />
          ))}
        </div>
      </div>

      {open && (
        <div
          role="tooltip"
          className="pointer-events-none absolute top-full z-20 mt-1 w-max max-w-[12rem] space-y-1.5 rounded-xl border border-border bg-card px-2.5 py-2 shadow-xl"
          style={{
            // Bajo el cuadrado y sin salirse: cuanto más a la derecha, más se desplaza a la izquierda.
            left: `calc(${PLOT_LEFT}px + (100% - ${PLOT_LEFT + PLOT_RIGHT}px) * ${anchor})`,
            transform: `translateX(-${anchor * 100}%)`,
          }}
        >
          {active.flatMap(group => group.events).map(event => (
            <div key={event.id} className="space-y-0.5">
              <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase text-foreground">
                <span className="h-2 w-2 shrink-0 rounded-[2px]" style={{ backgroundColor: eventColor(event.type) }} />
                {getEventLabel(event.type)}
              </span>
              <p className="text-[10px] text-muted-foreground">
                {new Date(event.date).toLocaleString(locale, {
                  timeZone: APP_TIME_ZONE, day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
                })}
              </p>
              {event.notes && <p className="text-[10px] italic leading-tight text-muted-foreground">“{event.notes}”</p>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
