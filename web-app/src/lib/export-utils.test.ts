import { describe, it, expect } from 'vitest';
import { buildCSV, buildXML } from './export-utils';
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
    expect(lines[0]).toBe('date,context,bp,pulse,spo2,weight,location,ca125,notes');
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

describe('buildXML', () => {
  it('escapa caracteres especiales de XML', () => {
    const xml = buildXML([metric({ notes: '<b> & "x"' })], t)!;
    expect(xml).toContain('<notes>&lt;b&gt; &amp; &quot;x&quot;</notes>');
    expect(xml.startsWith('<?xml')).toBe(true);
    expect(xml.match(/<registro>/g)).toHaveLength(1);
  });
});
