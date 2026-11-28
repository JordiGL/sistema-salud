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
  it('acepta un formulario vacío', () => {
    expect(metricSchema.safeParse(emptyMetric).success).toBe(true);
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
    const result = metricSchema.parse({ ...emptyMetric, measurementContext: '-' });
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
