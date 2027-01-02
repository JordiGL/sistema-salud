'use client';

import { useLocale } from 'next-intl';
import type { ChartPoint, ChartSeries } from './chart-types';
import { APP_TIME_ZONE } from '@/config/time';

/**
 * Registro señalado en la gráfica, en móvil: en vez de un cuadro flotante, que taparía media
 * gráfica, una barra que ocupa mientras tanto el sitio de la leyenda. Con una nota larga crece
 * hacia abajo para que se lea entera.
 */
export function PointBar({
  point,
  series,
  unit,
  filterLabel,
  renderFilterValue,
}: {
  point: ChartPoint;
  series: ChartSeries[];
  unit: string;
  filterLabel?: string;
  renderFilterValue: (value: string) => string;
}) {
  const locale = useLocale();
  // No `timestamp`: «Por horas» pone ahí la hora del día.
  const date = new Date(point.createdAt ?? point.timestamp);
  const format = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale, { timeZone: APP_TIME_ZONE, ...options }).format(date);
  const detail = [filterLabel && renderFilterValue(filterLabel), point.notes && `“${point.notes}”`].filter(Boolean).join(' · ');

  return (
    <div data-testid="point-bar" className="flex min-h-12 w-full flex-col justify-center rounded-xl border border-border bg-card px-3 py-1.5 text-foreground shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <p className="min-w-0 truncate text-xs font-bold">
          {format({ weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}
          <span className="mx-1.5 text-muted-foreground">·</span>
          {format({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })}
        </p>
        <p className="shrink-0 whitespace-nowrap text-base font-bold">
          {series.map(s => String(point[s.key] ?? '—')).join(' / ')}
          <span className="ml-1 text-[10px] font-normal text-muted-foreground">{unit}</span>
        </p>
      </div>
      {/* A todo el ancho: así una nota larga hace crecer la barra lo menos posible. */}
      {detail && <p className="break-words text-[11px] leading-snug text-muted-foreground">{detail}</p>}
    </div>
  );
}
