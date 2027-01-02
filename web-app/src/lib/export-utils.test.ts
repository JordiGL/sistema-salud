import { describe, it, expect } from 'vitest';
import { buildBackup, buildCSV, buildXML } from './export-utils';
import { DEFAULT_THRESHOLDS } from '@/types/thresholds';
import { Metric } from '@/types/metrics';

// Traducción falsa: devuelve la última parte de la clave.
const t = (key: string) => key.split('.').pop() ?? key;

const metric = (overrides: Record<string, unknown>): Metric =>
  ({ id: '1', createdAt: '2026-11-20T10:30:00Z', ...overrides }) as unknown as Metric;

describe('buildCSV', () => {
  it('devuelve null si no hay datos', () => {
    expect(buildCSV([], t)).toBeNull();
  });

  it('genera cabecera y una fila por registro', () => {
    const csv = buildCSV([metric({ bloodPressure: '120/80', pulse: 72 }), metric({ weight: 60 })], t)!;
    const lines = csv.split('\r\n');
    expect(lines).toHaveLength(3);
    expect(lines[0]).toBe('date,bp,pulse,spo2,ca125,context,weight,location,notes');
    expect(lines[1]).toContain(',120/80,72,');
    expect(lines[2]).toContain(',60,');
  });

  it('escapa comas y comillas en las notas', () => {
    const csv = buildCSV([metric({ notes: 'dijo "hola", vale' })], t)!;
    expect(csv).toContain('"dijo ""hola"", vale"');
  });

  it('traduce contexto y lugar', () => {
    const csv = buildCSV([metric({ measurementContext: 'chemo', weightLocation: 'home' })], t)!;
    expect(csv).toContain(',chemo,');
    expect(csv).toContain(',home,');
  });
});

describe('origen de la medición', () => {
  it('solo añade la columna si hay algo medido con un aparato', () => {
    expect(buildCSV([metric({ pulse: 70, source: 'manual' })], t)).not.toContain('source');
    const csv = buildCSV([metric({ pulse: 70, source: 'bluetooth', sourceName: 'H6M 123' })], t)!;
    expect(csv.split('\r\n')[0]).toContain('date,source,');
    expect(csv).toContain('bluetooth · H6M 123');
  });

  it('si no todo viene del mismo aparato, dice qué midió cada uno', () => {
    const mixed = { bloodPressure: '118/76', pulse: 70, spo2: 97, source: 'bluetooth', sourceName: 'Omron, Oxi' } as const;
    expect(buildCSV([metric({ ...mixed, sources: { bloodPressure: 'Omron', pulse: 'Omron', spo2: 'Oxi' } })], t)).toContain('"bluetooth · Omron (bp, pulse); Oxi (spo2)"');
    expect(buildCSV([metric({ ...mixed, sources: { spo2: 'Oxi' } })], t)).toContain('bluetooth · Oxi (spo2)');
  });
});

describe('fecha exportada', () => {
  it('sigue el idioma indicado', () => {
    const date = new Date('2026-11-20T10:30:00Z');
    const csvEs = buildCSV([metric({})], t, 'es')!;
    const csvUs = buildCSV([metric({})], t, 'en-US')!;
    expect(csvEs).toContain(date.toLocaleDateString('es'));
    expect(csvUs).toContain(date.toLocaleDateString('en-US'));
    expect(csvEs).not.toBe(csvUs);
  });
});

describe('buildXML', () => {
  it('quita los acentos de las etiquetas', () => {
    const accented = (key: string) => ({ 'Export.bp': 'Tensión', 'Export.spo2': 'Oxígeno' })[key] ?? t(key);
    const xml = buildXML([metric({ bloodPressure: '125/79', spo2: 97 })], accented)!;
    expect(xml).toContain('<Tension>125/79</Tension>');
    expect(xml).toContain('<Oxigeno>97</Oxigeno>');
  });

  it('escapa caracteres especiales de XML', () => {
    const xml = buildXML([metric({ notes: '<b> & "x"' })], t)!;
    expect(xml).toContain('<notes>&lt;b&gt; &amp; &quot;x&quot;</notes>');
    expect(xml.startsWith('<?xml')).toBe(true);
    expect(xml.match(/<registro>/g)).toHaveLength(1);
  });
});

describe('exportación con eventos', () => {
  const event = { id: 'e1', date: '2026-11-25T09:00:00Z', createdAt: '2026-11-25T09:00:00Z', type: 'CHEMOTHERAPY', notes: 'Ciclo 4' };

  it('añade la columna de evento y ordena por fecha, lo más reciente primero', () => {
    const csv = buildCSV([metric({ pulse: 70 }), event], t)!;
    const [header, first, second] = csv.split('\r\n');
    expect(header.split(',')[1]).toBe('event');
    expect(first).toContain('CHEMOTHERAPY');
    expect(first).toContain('Ciclo 4');
    expect(second).toContain('70');
  });

  it('sin eventos no añade la columna', () => {
    expect(buildCSV([metric({ pulse: 70 })], t)!.split('\r\n')[0]).not.toContain('event');
  });
});

describe('buildBackup', () => {
  it('incluye mediciones, eventos, umbrales y la fecha', () => {
    const backup = JSON.parse(
      buildBackup(
        { metrics: [metric({ pulse: 70 })], events: [], thresholds: DEFAULT_THRESHOLDS },
        new Date('2026-11-28T10:00:00Z'),
      ),
    );
    expect(backup).toMatchObject({ app: 'vital.ai', version: 1, exportedAt: '2026-11-28T10:00:00.000Z', events: [] });
    expect(backup.metrics[0].pulse).toBe(70);
    expect(backup.thresholds).toEqual(DEFAULT_THRESHOLDS);
  });
});
