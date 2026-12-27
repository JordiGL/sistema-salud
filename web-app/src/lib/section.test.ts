import { describe, it, expect } from 'vitest';
import { MEASURES } from '@/lib/measures';
import { MODULES } from '@/components/modules-provider';
import { parseSection, parseSettingsTab, sectionValue, settingsTabValue } from './section';

describe('pantalla en la dirección', () => {
  it('cada pantalla vuelve a sí misma', () => {
    for (const tab of ['bp', 'pulse', 'spo2', 'ca125', 'weight', 'settings'] as const) {
      expect(parseSection(sectionValue(tab), MEASURES, MODULES)).toBe(tab);
    }
  });

  it('Registros no lleva parámetro y es lo que se abre sin él o con uno desconocido', () => {
    expect(sectionValue('history')).toBeNull();
    expect(parseSection(undefined, MEASURES, MODULES)).toBe('history');
    expect(parseSection('nada', MEASURES, MODULES)).toBe('history');
  });

  it('una gráfica de una medida que el perfil no lleva abre Registros', () => {
    expect(parseSection('peso', MEASURES.filter((m) => m !== 'weight'), MODULES)).toBe('history');
  });

  it('sin el módulo Gráficas, ninguna gráfica se abre, pero Ajustes sí', () => {
    const sinGraficas = MODULES.filter((m) => m !== 'charts');
    expect(parseSection('peso', MEASURES, sinGraficas)).toBe('history');
    expect(parseSection('tension', MEASURES, sinGraficas)).toBe('history');
    expect(parseSection('ajustes', MEASURES, sinGraficas)).toBe('settings');
  });
});

describe('pestaña de Ajustes en la dirección', () => {
  it('cada pestaña vuelve a sí misma, con su nombre en español', () => {
    for (const tab of ['thresholds', 'report', 'notifications', 'family', 'appearance', 'account'] as const) {
      expect(parseSettingsTab(settingsTabValue(tab))).toBe(tab);
    }
    expect(settingsTabValue('family')).toBe('perfiles');
  });

  it('acepta los nombres del antiguo ?ajustes= y descarta lo desconocido', () => {
    expect(parseSettingsTab('account')).toBe('account');
    expect(parseSettingsTab('nada')).toBeUndefined();
    expect(parseSettingsTab(undefined)).toBeUndefined();
  });
});
