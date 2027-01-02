'use client';

import { useLocale, useTranslations } from 'next-intl';
import { APP_TIME_ZONE } from '@/config/time';
import type { Band } from './chart-types';

/** «vie, 11 dic 2026», «7–13 dic 2026», «11 dic 2026 · 08:00–09:00»… según lo que abarca la barra. */
function bandTitle({ unit, start, end }: Band, locale: string): string {
  const format = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale, { timeZone: APP_TIME_ZONE, ...options });
  if (unit === 'clock') return [start, end].map(hour => `${String(hour).padStart(2, '0')}:00`).join('–');
  if (unit === 'month') return format({ month: 'long', year: 'numeric' }).format(start);
  if (unit === 'week') return format({ day: 'numeric', month: 'short', year: 'numeric' }).formatRange(start, end - 1);
  const day = format({ weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }).format(start);
  if (unit === 'day') return day;
  const time = format({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  return `${day} · ${time.format(start)}–${time.format(end)}`;
}

/** Lo que hay en la barra señalada. En el móvil, la barra de encima de la gráfica; en el ordenador, un cuadro. */
export function BandDetails({ band, unit, mobile }: { band: Band; unit: string; mobile: boolean }) {
  const t = useTranslations('Charts');
  const title = bandTitle(band, useLocale());
  const { min, max, avg, count, out } = band;

  if (mobile) {
    return (
      <div data-testid="point-bar" className="flex min-h-12 w-full flex-col justify-center rounded-xl border border-border bg-card px-3 py-1.5 text-foreground shadow-sm">
        <div className="flex items-center justify-between gap-3">
          <p className="min-w-0 truncate text-xs font-bold">{title}</p>
          <p className="shrink-0 whitespace-nowrap text-base font-bold">
            {min === max ? min : `${min}–${max}`}
            <span className="ml-1 text-[10px] font-normal text-muted-foreground">{unit}</span>
          </p>
        </div>
        <p className="text-[11px] leading-snug text-muted-foreground">{t('bandDetail', { avg, count, out })}</p>
      </div>
    );
  }
  const rows: [string, number, string?][] = [
    [t('stats.max'), max, unit],
    [t('stats.avg'), avg, unit],
    [t('stats.min'), min, unit],
    [t('measurements'), count],
    [t('outOfLimits'), out],
  ];
  return (
    <div data-testid="band-details" className="w-[200px] rounded-2xl border border-border/10 bg-card/95 p-3 text-foreground shadow-xl backdrop-blur-md">
      <p className="mb-2 border-b border-border pb-2 text-xs font-bold">{title}</p>
      <dl className="flex flex-col gap-1.5">
        {rows.map(([label, value, suffix]) => (
          <div key={label} className="flex items-center justify-between">
            <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
            <dd className="text-sm font-bold">{value}{suffix && <span className="ml-1 text-[10px] font-normal text-muted-foreground">{suffix}</span>}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
