// Datos inventados para la base ficticia (MEJORAS-26). Nada sale de la base real.
// Siempre los mismos, con fechas relativas a «hoy» para que las gráficas tengan contenido.
import { DEFAULT_THRESHOLDS } from '../src/settings/business/default-thresholds.js';
import {
  ALL_MEASURES,
  NEW_PROFILE_MEASURES,
} from '../src/settings/business/measures.js';

/** Solo valen para la base local. */
export const SEED_PASSWORD = 'vitalai-local';

const DAY = 86_400_000;
const DAYS = 180;

const ADMIN = '00000000-0000-4000-8000-000000000001';
const EDITOR = '00000000-0000-4000-8000-000000000002';
const VIEWER = '00000000-0000-4000-8000-000000000003';
const FULL = '00000000-0000-4000-8000-000000000101';
const EMPTY = '00000000-0000-4000-8000-000000000102';
const BASE = '00000000-0000-4000-8000-000000000201';

const CHOLESTEROL = 'custom:c0e57e01';
const CREATININE = 'custom:c2ea7101';

export interface SeedMetric {
  profileId: string;
  createdAt: Date;
  createdById: string | null;
  bloodPressure: string;
  pulse: number;
  spo2: number;
  weight: number | null;
  ca125: number | null;
  measurementContext: string | null;
  weightLocation: string | null;
  notes: string | null;
  values: Record<string, number> | undefined;
  source: string;
  sourceName: string | null;
  sources: Record<string, string> | undefined;
  deviceId: string | null;
}

/** Azar con semilla: dos ejecuciones dan los mismos valores. */
function random(seed: number) {
  let state = seed;
  return (min: number, max: number, decimals = 0) => {
    state = (state * 48271) % 2147483647;
    return Number((min + (state / 2147483647) * (max - min)).toFixed(decimals));
  };
}

export function seedData(now: Date) {
  const between = random(20261219);
  /** Hace `days` días, a una hora fija. */
  const ago = (days: number, hour = 9) => {
    const date = new Date(now.getTime() - days * DAY);
    date.setUTCHours(hour, 0, 0, 0);
    // Lo de hoy no puede quedar en el futuro.
    return date > now ? new Date(now.getTime() - 60_000) : date;
  };

  const users = [
    {
      id: ADMIN,
      email: 'admin@example.com',
      name: 'Admin de prueba',
      isAdmin: true,
    },
    {
      id: EDITOR,
      email: 'editora@example.com',
      name: 'Editora de prueba',
      isAdmin: false,
    },
    {
      id: VIEWER,
      email: 'lector@example.com',
      name: 'Lector de prueba',
      isAdmin: false,
    },
  ];
  const profiles = [
    { id: FULL, name: 'Rosa Ejemplo' },
    { id: EMPTY, name: 'Perfil nuevo' },
  ];
  const members = [
    { profileId: FULL, userId: ADMIN, role: 'owner' },
    { profileId: FULL, userId: EDITOR, role: 'editor' },
    { profileId: FULL, userId: VIEWER, role: 'viewer' },
    { profileId: EMPTY, userId: ADMIN, role: 'owner' },
  ];

  const trend = (
    direction: 'up' | 'down',
    days: number | null,
    warningPct: number,
    dangerPct: number,
  ) => ({ direction, days, warningPct, dangerPct });
  const customMeasures = [
    {
      id: CHOLESTEROL.slice(7),
      name: 'Colesterol',
      unit: 'mg/dL',
      decimals: 0,
      min: 50,
      max: 500,
      warningMin: null,
      warningMax: 199,
      dangerMin: null,
      dangerMax: 239,
      group: 'lab',
      archived: false,
      alerts: { type: 'range', trend: trend('up', null, 15, 30) },
    },
    {
      id: CREATININE.slice(7),
      name: 'Creatinina',
      unit: 'mg/dL',
      decimals: 2,
      min: 0,
      max: 15,
      warningMin: null,
      warningMax: 1.2,
      dangerMin: null,
      dangerMax: 2,
      group: 'lab',
      archived: false,
      alerts: { type: 'both', trend: trend('up', 90, 20, 50) },
    },
    {
      id: '0d010101',
      name: 'Dolor',
      unit: '/10',
      decimals: 0,
      min: 0,
      max: 10,
      warningMin: null,
      warningMax: 3,
      dangerMin: null,
      dangerMax: 6,
      group: 'vitals',
      archived: true,
      alerts: { type: 'range', trend: trend('up', null, 50, 100) },
    },
  ];

  const options = {
    event: [
      {
        id: 'custom:e0000001',
        name: 'Fisioterapia',
        color: '#0d9488',
        archived: false,
      },
    ],
    context: [
      { id: 'custom:c0000001', name: 'Después de caminar', archived: false },
    ],
    location: [
      { id: 'custom:10000001', name: 'Casa de la familia', archived: false },
    ],
  };
  const settings = [
    {
      profileId: FULL,
      key: 'measures',
      value: [...ALL_MEASURES, CHOLESTEROL, CREATININE],
    },
    { profileId: EMPTY, key: 'measures', value: [...NEW_PROFILE_MEASURES] },
    { profileId: FULL, key: 'custom_options', value: options },
    {
      profileId: FULL,
      key: 'clinical_thresholds',
      // El CA-125 avisa también si sube (de serie no trae porcentaje).
      value: {
        ...DEFAULT_THRESHOLDS,
        ca125: {
          ...DEFAULT_THRESHOLDS.ca125,
          trend: { ...trend('up', null, 30, 100), dangerPct: null },
        },
      },
    },
  ];

  const metrics: SeedMetric[] = [];
  for (let day = DAYS; day >= 0; day--) {
    // Cada 17 días, un mal día: tensión alta, oxígeno bajo y fiebre.
    const bad = day % 17 === 4;
    const values: Record<string, number> = {};
    if (day % 2 === 0)
      values.glucose = bad ? between(190, 270) : between(82, 135);
    if (day % 4 === 0)
      values.temperature = bad ? between(37.8, 39, 1) : between(36.1, 36.9, 1);
    if (day % 90 === 0) values.hba1c = between(5.2, 6, 1);
    if (day % 7 === 0) {
      values.bodyFat = between(27, 31, 1);
      values.muscleMass = between(39, 42, 1);
      values.bodyWater = between(30, 33, 1);
      values.basalMetabolism = between(1250, 1350);
    }
    if (day % 30 === 0) {
      values[CHOLESTEROL] = day === 0 ? 246 : between(175, 225);
      values[CREATININE] = day === 0 ? 1.4 : between(0.7, 1, 2);
    }
    // El peso baja en las últimas tres semanas lo bastante para avisar.
    const weight =
      day % 3 === 0
        ? Number(
            (
              between(63.6, 64.4, 1) - (day < 21 ? (21 - day) * 0.22 : 0)
            ).toFixed(1),
          )
        : null;
    // CA-125 cada tres semanas; el último, con una subida clara.
    const ca125 =
      day % 21 === 0
        ? day === 0
          ? between(46, 52, 1)
          : between(18, 26, 1)
        : null;
    const source =
      day % 11 === 0 ? 'device' : day % 5 === 0 ? 'bluetooth' : 'manual';

    metrics.push({
      profileId: FULL,
      createdAt: ago(day, 8 + (day % 3) * 4),
      createdById: source === 'device' ? null : day % 6 === 0 ? EDITOR : ADMIN,
      bloodPressure: bad
        ? `${between(142, 156)}/${between(91, 97)}`
        : `${between(108, 127)}/${between(68, 82)}`,
      pulse: bad ? between(104, 124) : between(62, 92),
      spo2: bad ? between(91, 94) : between(96, 99),
      weight,
      ca125,
      measurementContext:
        day % 13 === 0 ? 'custom:c0000001' : day % 19 === 0 ? 'stress' : null,
      weightLocation:
        weight === null
          ? null
          : day % 27 === 0
            ? 'custom:10000001'
            : day % 2 === 0
              ? 'home'
              : 'pharmacy',
      notes: bad ? 'Mal día: cansancio y algo de fiebre.' : null,
      values: Object.keys(values).length > 0 ? values : undefined,
      source,
      sourceName:
        source === 'device'
          ? 'Banda de prueba'
          : source === 'bluetooth'
            ? 'Tensiómetro de prueba'
            : null,
      // Del tensiómetro, la tensión y el pulso; el resto, a mano.
      sources:
        source === 'bluetooth'
          ? {
              bloodPressure: 'Tensiómetro de prueba',
              pulse: 'Tensiómetro de prueba',
            }
          : undefined,
      deviceId: source === 'device' ? BASE : null,
    });
  }

  const event = (day: number, type: string, notes: string | null = null) => ({
    profileId: FULL,
    createdById: ADMIN,
    date: ago(day, 10),
    createdAt: ago(day, 10),
    type,
    notes,
  });
  const events = [
    ...[168, 147, 126, 105, 84, 63, 42].map((d) => event(d, 'CHEMOTHERAPY')),
    ...[150, 90, 30].map((d) =>
      event(d, 'DOCTOR_VISIT', 'Revisión de prueba.'),
    ),
    ...[88, 28, 1].map((d) => event(d, 'BLOOD_TEST')),
    event(60, 'IMAGING'),
    ...[75, 45, 15].map((d) => event(d, 'custom:e0000001')),
    event(4, 'SYMPTOM_FLARE', 'Dolor de espalda.'),
  ];

  const devices = [
    { id: BASE, profileId: FULL, name: 'Base de prueba', createdById: ADMIN },
  ];

  return {
    users,
    profiles,
    members,
    customMeasures,
    settings,
    devices,
    metrics,
    events,
  };
}
