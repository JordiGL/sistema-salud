'use client';

import { useTranslations } from 'next-intl';
import { isExtraMeasure } from '@/lib/extra-measures';
import type { ChartSeries } from './chart-types';

/** Nombre de una serie: el texto propio (medidas propias), el de las medidas nuevas o el de Gráficas. */
export function useSeriesLabel() {
  const tCharts = useTranslations('Charts');
  const tExtra = useTranslations('ExtraMeasures');
  return (series: Pick<ChartSeries, 'label' | 'labelKey'>): string =>
    series.label ?? (isExtraMeasure(series.labelKey) ? tExtra(series.labelKey) : tCharts(series.labelKey));
}
