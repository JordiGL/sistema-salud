import { describe, expect, it } from 'vitest';
import type { Metric } from '@/types/metrics';
import { namesOf, readSources, sourcesOf, type Readings } from './source';

const metric = (extra: Partial<Metric>): Metric => ({ id: '1', createdAt: '2026-12-01T10:00:00Z', ...extra });

describe('sourcesOf', () => {
  it('lo escrito a mano o leído de un análisis no viene de ningún aparato', () => {
    expect(sourcesOf(metric({ pulse: 70 }))).toEqual({});
    expect(sourcesOf(metric({ ca125: 20, source: 'document' }))).toEqual({});
  });

  it('dice qué aparato midió cada valor, solo de los que hay', () => {
    const mixed = metric({ pulse: 70, values: { glucose: 104 }, source: 'bluetooth', sourceName: 'Contour', sources: { glucose: 'Contour', spo2: 'Oxi' } });
    expect(sourcesOf(mixed)).toEqual({ glucose: 'Contour' });
  });

  it('sin guardarlo por valor: de una base, todo; de la web, el pulso', () => {
    const values = { bloodPressure: '118/76', pulse: 64, sourceName: 'Omron' };
    expect(sourcesOf(metric({ ...values, source: 'device' }))).toEqual({ bloodPressure: 'Omron', pulse: 'Omron' });
    expect(sourcesOf(metric({ ...values, source: 'bluetooth' }))).toEqual({ pulse: 'Omron' });
    expect(sourcesOf(metric({ pulse: 64, source: 'device' }))).toEqual({ pulse: '' });
  });
});

describe('readSources', () => {
  const omron = (value: string) => ({ value, name: 'Omron M7' });
  const readings: Readings = { bloodPressure: omron('118/76'), pulse: omron('64') };

  it('vale aunque los valores ya sean números', () => {
    expect(readSources(readings, { bloodPressure: '118/76', pulse: 64 })).toEqual({ bloodPressure: 'Omron M7', pulse: 'Omron M7' });
    expect(readSources({ temperature: { value: '36.6', name: 'Termo' } }, { temperature: 36.6 })).toEqual({ temperature: 'Termo' });
  });

  it('lo corregido, quitado o escrito a mano no cuenta', () => {
    expect(readSources(readings, { bloodPressure: '118/76', pulse: 70 })).toEqual({ bloodPressure: 'Omron M7' });
    expect(readSources(readings, { bloodPressure: '', spo2: 97 })).toEqual({});
  });
});

describe('namesOf', () => {
  it('sin repetir y, como mucho, 60 caracteres', () => {
    expect(namesOf({ bloodPressure: 'Omron', pulse: 'Omron', spo2: 'Oxi' })).toBe('Omron, Oxi');
    expect(namesOf({ spo2: 'a'.repeat(50), pulse: 'b'.repeat(50) })).toHaveLength(60);
    expect(namesOf({})).toBeNull();
  });
});
