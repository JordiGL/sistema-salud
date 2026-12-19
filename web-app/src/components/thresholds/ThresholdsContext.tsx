'use client';

import { createContext, useContext, useMemo, useState } from 'react';
import type { Metric } from '@/types/metrics';
import { DEFAULT_THRESHOLDS, ThresholdConfig } from '@/types/thresholds';
import { useCustomMeasures } from '@/components/custom-measures-provider';
import { computeStatuses, MetricStatuses } from '@/lib/thresholds';

interface ThresholdsContextValue {
  thresholds: ThresholdConfig;
  setThresholds: (config: ThresholdConfig) => void;
  /** Estado de cada medida por id de registro. */
  statuses: Map<string, MetricStatuses>;
}

const ThresholdsContext = createContext<ThresholdsContextValue | null>(null);

/** Umbrales clínicos y estado de cada registro calculado con ellos. */
export function ThresholdsProvider({ initialThresholds, metrics, children }: {
  initialThresholds: ThresholdConfig;
  metrics: Metric[];
  children: React.ReactNode;
}) {
  const [thresholds, setThresholds] = useState(initialThresholds);
  const { custom } = useCustomMeasures();
  const statuses = useMemo(() => computeStatuses(metrics, thresholds, custom), [metrics, thresholds, custom]);

  const value = useMemo(() => ({ thresholds, setThresholds, statuses }), [thresholds, statuses]);
  return <ThresholdsContext.Provider value={value}>{children}</ThresholdsContext.Provider>;
}

const FALLBACK: ThresholdsContextValue = {
  thresholds: DEFAULT_THRESHOLDS,
  setThresholds: () => {},
  statuses: new Map(),
};

export function useThresholds() {
  return useContext(ThresholdsContext) ?? FALLBACK;
}

/** Estado de las medidas de un registro (undefined si no se conoce). */
export function useMetricStatuses(id: string): MetricStatuses | undefined {
  return useThresholds().statuses.get(id);
}
