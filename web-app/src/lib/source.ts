import type { Metric } from '@/types/metrics';

/** Medida con un aparato (desde la app o por una base), no escrita a mano. */
export const fromDevice = (metric: Metric) => !!metric.source && metric.source !== 'manual';
