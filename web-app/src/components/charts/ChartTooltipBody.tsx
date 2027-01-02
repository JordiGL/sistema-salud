'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useSeriesLabel } from './useSeriesLabel';
import type { ChartPoint, ChartSeries } from './chart-types';
import { APP_TIME_ZONE } from '@/config/time';

/** Cuadro que aparece al pasar por un punto: fecha y valores. */
export function ChartTooltipBody({
  point,
  series,
  unit,
  byContext,
  filterLabel,
  renderFilterValue,
}: {
  point: ChartPoint;
  series: ChartSeries[];
  unit: string;
  byContext: boolean;
  filterLabel?: string;
  renderFilterValue: (value: string) => string;
}) {
  const t = useTranslations();
  const seriesLabel = useSeriesLabel();
  const tFilter = useTranslations('Filters');
  const locale = useLocale();
  // No `timestamp`: «Por horas» pone ahí la hora del día.
  const date = new Date(point.createdAt ?? point.timestamp);

  return (
    <div className="w-[200px] rounded-2xl border border-border/10 shadow-xl bg-card/95 backdrop-blur-md p-3 text-foreground">
      <div className="flex flex-col border-b border-border pb-2 mb-2">
        <span className="text-xs font-medium text-muted-foreground">{t('History.cols.date')}</span>
        <span className="text-xs font-bold text-foreground">
          {date.toLocaleDateString(locale, { timeZone: APP_TIME_ZONE, day: 'numeric', month: 'numeric', year: 'numeric' })}
          <span className="mx-1 text-muted">|</span>
          {date.toLocaleTimeString(locale, { timeZone: APP_TIME_ZONE, hour: '2-digit', minute: '2-digit', hour12: false })}
        </span>
      </div>

        <div className="flex flex-col gap-2 w-full">
          {series.map(s => (
            <div key={s.key} className="flex items-center justify-between w-full my-0.5">
              <span className="text-muted-foreground text-xs font-medium">{seriesLabel(s)}</span>
              <span className="font-bold text-foreground text-sm">
                {String(point[s.key])}
                <span className="ml-1 font-normal text-[10px] text-muted-foreground">{unit}</span>
              </span>
            </div>
          ))}
          {filterLabel && (
            <div className="flex items-center justify-between w-full pt-1.5 border-t border-border">
              <span className="text-xs font-medium text-muted-foreground">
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
    </div>
  );
}
