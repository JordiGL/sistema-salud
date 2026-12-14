import type { Metric } from '@/types/metrics';

/** Medida con un aparato (desde la app o por una base), no escrita a mano. */
export const fromDevice = (metric: Metric) => !!metric.source && metric.source !== 'manual';

/**
 * Si ese valor en concreto lo puso un aparato. El origen se guarda por medición y de momento
 * el único aparato es la banda de pulso; con más aparatos tendrá que guardarse por valor.
 */
export const valueFromDevice = (metric: Metric, value: 'pulse') => value === 'pulse' && fromDevice(metric);
