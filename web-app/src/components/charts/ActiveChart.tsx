'use client';

import { MetricChart } from './MetricChart';
import { chartConfigFor, type ChartTab } from './chart-configs';
import { useCustomMeasures } from '@/components/custom-measures-provider';
import type { HealthEvent, Metric } from '@/types/metrics';

/** La gráfica de una pestaña; las medidas propias salen de su definición, que llega con el perfil. */
export function ActiveChart({ tab, data, events }: { tab: ChartTab; data: Metric[]; events: HealthEvent[] }) {
  const { custom } = useCustomMeasures();
  const config = chartConfigFor(tab, custom);
  if (!config) return null;
  return <MetricChart key={tab} config={config} data={data} events={events} />;
}
