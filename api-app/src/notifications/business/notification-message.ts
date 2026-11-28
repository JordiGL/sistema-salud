// Texto de la notificación de un registro fuera de rango, en el idioma del dispositivo.
import type {
  HealthStatus,
  MetricStatuses,
  StatusMetric,
} from '../../settings/business/metric-status.js';

export type NotificationLocale = 'es' | 'ca';

const TEXTS: Record<
  NotificationLocale,
  {
    danger: string;
    warning: string;
    test: string;
    testBody: string;
    labels: Record<
      'bloodPressure' | 'pulse' | 'spo2' | 'weight' | 'ca125',
      string
    >;
  }
> = {
  es: {
    danger: 'Alerta',
    warning: 'Aviso',
    test: 'Notificación de prueba',
    testBody: 'Las notificaciones funcionan en este dispositivo.',
    labels: {
      bloodPressure: 'Tensión',
      pulse: 'Pulso',
      spo2: 'Oxígeno',
      weight: 'Peso',
      ca125: 'CA125',
    },
  },
  ca: {
    danger: 'Alerta',
    warning: 'Avís',
    test: 'Notificació de prova',
    testBody: 'Les notificacions funcionen en aquest dispositiu.',
    labels: {
      bloodPressure: 'Tensió',
      pulse: 'Pols',
      spo2: 'Oxigen',
      weight: 'Pes',
      ca125: 'CA125',
    },
  },
};

export interface PushPayload {
  title: string;
  body: string;
  url: string;
  tag?: string;
}

export const toLocale = (value: string): NotificationLocale =>
  value === 'ca' ? 'ca' : 'es';

const isOut = (status: HealthStatus) => status !== 'normal';

/** "Alerta · Vital.ai" y la lista de medidas fuera de rango con su valor. */
export function buildAlertMessage(
  metric: StatusMetric,
  statuses: MetricStatuses,
  level: Exclude<HealthStatus, 'normal'>,
  locale: NotificationLocale,
): PushPayload {
  const text = TEXTS[locale];
  const parts: string[] = [];

  if (isOut(statuses.systolic) || isOut(statuses.diastolic)) {
    parts.push(`${text.labels.bloodPressure} ${metric.bloodPressure}`);
  }
  if (isOut(statuses.pulse))
    parts.push(`${text.labels.pulse} ${metric.pulse} bpm`);
  if (isOut(statuses.spo2)) parts.push(`${text.labels.spo2} ${metric.spo2}%`);
  if (isOut(statuses.weight))
    parts.push(`${text.labels.weight} ${metric.weight} kg`);
  if (isOut(statuses.ca125))
    parts.push(`${text.labels.ca125} ${metric.ca125} U/ml`);

  return {
    title: `${text[level]} · Vital.ai`,
    body: parts.join(' · '),
    url: `/${locale}`,
    tag: `metric-${metric.id}`,
  };
}

export function buildTestMessage(locale: NotificationLocale): PushPayload {
  return {
    title: TEXTS[locale].test,
    body: TEXTS[locale].testBody,
    url: `/${locale}`,
  };
}
