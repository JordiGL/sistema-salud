// Texto de la notificación de un registro fuera de rango, en el idioma del dispositivo.
import { labMeasureName } from '../../settings/business/lab-names.js';
import type {
  HealthStatus,
  MetricStatuses,
  StatusMetric,
} from '../../settings/business/metric-status.js';

import type { CustomMeasure } from '../../settings/business/custom-measures.js';
import {
  EXTRA_KEYS,
  EXTRA_MEASURES,
  type ExtraMeasure,
} from '../../settings/business/extra-measures.js';

export type NotificationLocale = 'es' | 'ca';

const TEXTS: Record<
  NotificationLocale,
  {
    danger: string;
    warning: string;
    test: string;
    testBody: string;
    labels: Record<
      'bloodPressure' | 'pulse' | 'spo2' | 'weight' | 'ca125' | ExtraMeasure,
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
      glucose: 'Glucosa',
      hba1c: 'HbA1c',
      temperature: 'Temperatura',
      bodyFat: 'Grasa corporal',
      muscleMass: 'Masa muscular',
      bodyWater: 'Agua corporal',
      basalMetabolism: 'Metabolismo basal',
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
      glucose: 'Glucosa',
      hba1c: 'HbA1c',
      temperature: 'Temperatura',
      bodyFat: 'Greix corporal',
      muscleMass: 'Massa muscular',
      bodyWater: 'Aigua corporal',
      basalMetabolism: 'Metabolisme basal',
    },
  },
};

/**
 * Perfil del que habla el aviso. `name` solo va si quien lo recibe tiene acceso a más de un
 * perfil: con uno solo el título se queda como «Alerta · Vitalai» (suele llamarse «Principal»).
 */
export interface ProfileLabel {
  id: string;
  name?: string;
}

/** Al tocar el aviso se abre ese perfil, no el último que se usó en el dispositivo. */
const profileUrl = (locale: NotificationLocale, profile: ProfileLabel) =>
  `/${locale}?perfil=${encodeURIComponent(profile.id)}`;

export interface PushPayload {
  title: string;
  body: string;
  url: string;
  tag?: string;
}

export const toLocale = (value: string): NotificationLocale =>
  value === 'ca' ? 'ca' : 'es';

const isOut = (status: HealthStatus) => status !== 'normal';

/** "Alerta · Vitalai" y la lista de medidas fuera de rango con su valor. */
export function buildAlertMessage(
  metric: StatusMetric,
  statuses: MetricStatuses,
  level: Exclude<HealthStatus, 'normal'>,
  locale: NotificationLocale,
  profile: ProfileLabel,
  custom: readonly CustomMeasure[] = [],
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
  const values = (metric.values ?? {}) as Record<string, unknown>;
  for (const key of EXTRA_KEYS) {
    if (isOut(statuses[key])) {
      parts.push(
        `${text.labels[key]} ${String(values[key])} ${EXTRA_MEASURES[key].unit}`,
      );
    }
  }

  for (const measure of custom) {
    if (isOut(statuses[measure.key as `custom:${string}`])) {
      parts.push(
        `${labMeasureName(measure.name, locale)} ${String(values[measure.key])} ${measure.unit}`.trim(),
      );
    }
  }

  return {
    title: `${text[level]} · ${profile.name ?? 'Vitalai'}`,
    body: parts.join(' · '),
    url: profileUrl(locale, profile),
    tag: `metric-${metric.id}`,
  };
}

const BATTERY: Record<
  NotificationLocale,
  (percent: number, device?: string) => string
> = {
  es: (n, device) =>
    `${device ? `A «${device}»` : 'Al dispositivo'} le queda poca batería (${n} %).`,
  ca: (n, device) =>
    `${device ? `A «${device}»` : 'Al dispositiu'} li queda poca bateria (${n} %).`,
};

export function buildBatteryMessage(
  percent: number,
  locale: NotificationLocale,
  profile: ProfileLabel,
  device?: string,
): PushPayload {
  return {
    title: `${TEXTS[locale].warning} · ${profile.name ?? 'Vitalai'}`,
    body: BATTERY[locale](percent, device),
    url: profileUrl(locale, profile),
    tag: `battery-${profile.id}${device ? `-${device}` : ''}`,
  };
}

const OFFLINE: Record<NotificationLocale, (name: string) => string> = {
  es: (name) => `La base «${name}» lleva más de un día sin conectarse.`,
  ca: (name) => `La base «${name}» fa més d'un dia que no es connecta.`,
};

export function buildOfflineMessage(
  name: string,
  locale: NotificationLocale,
  profile: ProfileLabel,
): PushPayload {
  return {
    title: `${TEXTS[locale].warning} · ${profile.name ?? 'Vitalai'}`,
    body: OFFLINE[locale](name),
    url: profileUrl(locale, profile),
    tag: `offline-${profile.id}`,
  };
}

const BACKUP: Record<
  NotificationLocale,
  { title: string; body: (days: number) => string }
> = {
  es: {
    title: 'Copia de seguridad',
    body: (days) =>
      `Hace ${days} días de la última. Enciende el ordenador que las hace.`,
  },
  ca: {
    title: 'Còpia de seguretat',
    body: (days) =>
      `Fa ${days} dies de l'última. Engega l'ordinador que les fa.`,
  },
};

/** Demasiados días sin copia (solo para administradores). Abre Ajustes → Cuenta. */
export function buildBackupMessage(
  days: number,
  locale: NotificationLocale,
): PushPayload {
  return {
    title: `${BACKUP[locale].title} · Vitalai`,
    body: BACKUP[locale].body(days),
    url: `/${locale}?seccion=ajustes&pestana=cuenta`,
    tag: 'backup',
  };
}

export function buildTestMessage(locale: NotificationLocale): PushPayload {
  return {
    title: TEXTS[locale].test,
    body: TEXTS[locale].testBody,
    url: `/${locale}`,
  };
}

const REMINDER: Record<
  NotificationLocale,
  { title: string; today: string; days: (n: number) => string }
> = {
  es: {
    title: 'Recordatorio',
    today: 'Hoy aún no hay ningún registro.',
    days: (n) => `Hace ${n} días que no hay ningún registro.`,
  },
  ca: {
    title: 'Recordatori',
    today: 'Avui encara no hi ha cap registre.',
    days: (n) => `Fa ${n} dies que no hi ha cap registre.`,
  },
};

/** Recordatorio de registrar las medidas. */
export function buildReminderMessage(
  everyDays: number,
  locale: NotificationLocale,
  profile: ProfileLabel,
): PushPayload {
  const text = REMINDER[locale];
  return {
    title: `${text.title} · ${profile.name ?? 'Vitalai'}`,
    body: everyDays === 1 ? text.today : text.days(everyDays),
    // Abre ya el formulario de nuevo registro: es para lo que se recuerda.
    url: `${profileUrl(locale, profile)}&nuevo=1`,
    // Uno por perfil: el de un perfil no sustituye al de otro en el móvil.
    tag: `reminder-${profile.id}`,
  };
}
