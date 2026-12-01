import { describe, it, expect } from 'vitest';
import { metricSchema, eventSchema } from './schemas';

const emptyMetric = {
  bloodPressure: '',
  pulse: '',
  spo2: '',
  ca125: '',
  weight: '',
  notes: '',
  measurementContext: '',
  weightLocation: '',
};

describe('metricSchema', () => {
  it('rechaza un formulario sin ninguna medición, aunque lleve notas', () => {
    const result = metricSchema.safeParse({ ...emptyMetric, notes: 'solo notas' });
    expect(result.success).toBe(false);
    expect(metricSchema.safeParse({ ...emptyMetric, pulse: '70' }).success).toBe(true);
    expect(metricSchema.safeParse({ ...emptyMetric, bloodPressure: '120/80' }).success).toBe(true);
  });

  it('convierte los campos numéricos de texto a número', () => {
    const result = metricSchema.parse({ ...emptyMetric, pulse: '72', spo2: '98', weight: '61.5' });
    expect(result.pulse).toBe(72);
    expect(result.spo2).toBe(98);
    expect(result.weight).toBe(61.5);
    expect(result.ca125).toBeUndefined();
  });

  it('valida el formato de la tensión', () => {
    expect(metricSchema.safeParse({ ...emptyMetric, bloodPressure: '120/80' }).success).toBe(true);
    expect(metricSchema.safeParse({ ...emptyMetric, bloodPressure: '120-80' }).success).toBe(false);
  });

  it('rechaza una sistólica menor que la diastólica', () => {
    expect(metricSchema.safeParse({ ...emptyMetric, bloodPressure: '70/80' }).success).toBe(false);
  });

  it('rechaza valores fuera de rango', () => {
    expect(metricSchema.safeParse({ ...emptyMetric, spo2: '101' }).success).toBe(false);
    expect(metricSchema.safeParse({ ...emptyMetric, pulse: '-1' }).success).toBe(false);
  });

  it('trata "-" como contexto vacío', () => {
    const result = metricSchema.parse({ ...emptyMetric, pulse: '70', measurementContext: '-' });
    expect(result.measurementContext).toBe('');
  });

  it('rechaza un contexto desconocido', () => {
    expect(metricSchema.safeParse({ ...emptyMetric, measurementContext: 'otro' }).success).toBe(false);
  });
});

describe('eventSchema', () => {
  it('exige tipo y una fecha válida', () => {
    expect(eventSchema.safeParse({ type: 'chemo', date: '2026-11-20' }).success).toBe(true);
    expect(eventSchema.safeParse({ type: '', date: '2026-11-20' }).success).toBe(false);
    expect(eventSchema.safeParse({ type: 'chemo', date: 'no es fecha' }).success).toBe(false);
  });
});

describe('mensajes de error', () => {
  // Son claves de traducción: FormMessage las muestra en el idioma de la app.
  const firstMessage = (result: { success: boolean; error?: { issues: { message: string }[] } }) =>
    result.error?.issues[0]?.message;

  it('devuelven claves del grupo Validation', () => {
    expect(firstMessage(metricSchema.safeParse({ ...emptyMetric, bloodPressure: '120-80' }))).toBe('Validation.bpFormat');
    expect(firstMessage(metricSchema.safeParse({ ...emptyMetric, bloodPressure: '70/80' }))).toBe('Validation.bpOrder');
    expect(firstMessage(metricSchema.safeParse({ ...emptyMetric, pulse: '300' }))).toBe('Validation.tooHigh');
    expect(firstMessage(metricSchema.safeParse({ ...emptyMetric, spo2: '-1' }))).toBe('Validation.tooLow');
    expect(firstMessage(eventSchema.safeParse({ type: '', date: '2026-11-20' }))).toBe('Validation.eventType');
  });
});
