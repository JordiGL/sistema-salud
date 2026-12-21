import type { Metric } from '@/types/metrics';

/** Medida con un aparato (desde la app o por una base), no escrita a mano ni leída de un análisis. */
export const fromDevice = (metric: Metric) => metric.source === 'bluetooth' || metric.source === 'device';

/** Que no se ha escrito a mano: de un aparato o de un documento. */
export const hasOrigin = (metric: Metric) => fromDevice(metric) || metric.source === 'document';

/**
 * Si ese valor en concreto lo puso un aparato. El origen se guarda por medición y de momento
 * el único aparato es la banda de pulso; con más aparatos tendrá que guardarse por valor.
 */
export const valueFromDevice = (metric: Metric, value: 'pulse') => value === 'pulse' && fromDevice(metric);
