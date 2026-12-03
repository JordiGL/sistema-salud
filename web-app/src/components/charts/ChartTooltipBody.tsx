'use client';

import { eventColor } from '@/lib/chart-utils';
import { useLocale, useTranslations } from 'next-intl';
import type { ChartPoint, ChartSeries } from './chart-types';
import { APP_TIME_ZONE } from '@/config/time';

/** Cuadro que aparece al pasar por un punto: fecha y valores, o el evento. */
export function ChartTooltipBody({
  point,
  series,
  unit,
  byContext,
  filterLabel,
  renderFilterValue,
  getEventLabel,
}: {
  point: ChartPoint;
  series: ChartSeries[];
  unit: string;
  byContext: boolean;
  filterLabel?: string;
  renderFilterValue: (value: string) => string;
  getEventLabel: (type?: string) => string;
}) {
  const t = useTranslations();
  const tCharts = useTranslations('Charts');
  const tFilter = useTranslations('Filters');
  const locale = useLocale();
  const date = new Date(point.timestamp);

  return (
    <div className="w-[200px] rounded-2xl border border-border/10 shadow-xl bg-card/95 backdrop-blur-md p-3 text-foreground">
      <div className="flex flex-col border-b border-border pb-2 mb-2">
        {point.week ? (
          <>
            {/* Media semanal: semana y cuántos registros la forman. */}
            <span className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider">{tCharts('weekOf')}</span>
            <span className="text-xs font-bold text-foreground">
              {new Date(`${point.week}T12:00:00Z`).toLocaleDateString(locale, { timeZone: APP_TIME_ZONE, day: 'numeric', month: 'numeric', year: 'numeric' })}
            </span>
            <span className="text-[10px] text-muted-foreground">{tCharts('weekAverage', { count: point.count ?? 0 })}</span>
          </>
        ) : (
          <>
            <span className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider">{t('History.cols.date')}</span>
            <span className="text-xs font-bold text-foreground">
              {date.toLocaleDateString(locale, { timeZone: APP_TIME_ZONE, day: 'numeric', month: 'numeric', year: 'numeric' })}
              <span className="mx-1 text-muted">|</span>
              {date.toLocaleTimeString(locale, { timeZone: APP_TIME_ZONE, hour: '2-digit', minute: '2-digit', hour12: false })}
            </span>
          </>
        )}
      </div>

      {point.isEvent ? (
        <div className="space-y-1">
          <span className="flex items-center gap-1.5 text-xs uppercase font-bold text-foreground">
            <span className="w-2 h-2 rounded-[2px]" style={{ backgroundColor: eventColor(point.type) }} />
            {getEventLabel(point.type)}
          </span>
          {point.notes && <p className="text-[11px] text-muted-foreground italic leading-tight">“{point.notes}”</p>}
        </div>
      ) : (
        <div className="flex flex-col gap-2 w-full">
          {series.map(s => (
            <div key={s.key} className="flex items-center justify-between w-full my-0.5">
              <span className="text-muted-foreground text-xs font-medium">{tCharts(s.labelKey)}</span>
              <span className="font-bold text-foreground text-sm">
                {String(point[s.key])}
                <span className="ml-1 font-normal text-[10px] text-muted-foreground">{unit}</span>
              </span>
            </div>
          ))}
          {filterLabel && (
            <div className="flex items-center justify-between w-full pt-1.5 border-t border-border">
              <span className="text-muted-foreground text-[10px] uppercase font-bold tracking-tight">
                {byContext ? t('History.cols.context') : tFilter('location')}
              </span>
              <span className="text-muted-foreground text-[11px] font-semibold italic">{renderFilterValue(filterLabel)}</span>
            </div>
          )}
          {point.notes && (
            <div className="pt-1.5 border-t border-border">
              <p className="text-[11px] text-muted-foreground italic leading-tight">“{point.notes}”</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
