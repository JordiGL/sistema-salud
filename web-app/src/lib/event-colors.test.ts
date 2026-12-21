import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { DEFAULT_EVENT_COLORS, eventColorCss, eventColorVar } from './event-colors';
import { eventColor } from './chart-utils';

describe('colores de los tipos de evento', () => {
  it('los de serie coinciden con los de globals.css, en claro y en oscuro', () => {
    const css = readFileSync('src/app/globals.css', 'utf8');
    const [light, dark] = css.split(/^\s*\.dark \{/m);
    for (const [type, colors] of Object.entries(DEFAULT_EVENT_COLORS)) {
      expect(light).toContain(`--event-${type}: ${colors.light};`);
      expect(dark).toContain(`--event-${type}: ${colors.dark};`);
    }
  });

  it('sin cambios, no hay CSS', () => {
    expect(eventColorCss({ event: [], eventColors: {} })).toBe('');
  });

  it('un tipo de serie y uno propio llevan su color en cada tema', () => {
    const css = eventColorCss({
      event: [{ id: 'custom:ab12cd34', name: 'Cita', color: '#112233', darkColor: '#aabbcc', archived: false }],
      eventColors: { CHEMOTHERAPY: { light: '#aa00cc', dark: '#00ccaa' } },
    });
    expect(css).toBe('html:root{--event-CHEMOTHERAPY:#aa00cc;--event-custom-ab12cd34:#112233}html.dark{--event-CHEMOTHERAPY:#00ccaa;--event-custom-ab12cd34:#aabbcc}');
  });

  it('un tipo propio sin color oscuro usa el mismo; lo mal escrito se descarta', () => {
    const css = eventColorCss({
      event: [
        { id: 'custom:ab12cd34', name: 'Cita', color: '#112233', archived: false },
        { id: 'custom:x;}body{', name: 'Mal', color: '#112233', archived: false },
        { id: 'custom:00000001', name: 'Mal', color: 'red}', archived: false },
      ],
      eventColors: { CHEMOTHERAPY: { light: 'red', dark: '#00ccaa' }, NOPE: { light: '#000000', dark: '#000000' } },
    });
    expect(css).toBe('html:root{--event-custom-ab12cd34:#112233}html.dark{--event-custom-ab12cd34:#112233}');
  });

  it('eventColor apunta a la variable del tipo', () => {
    expect(eventColorVar('custom:ab12cd34')).toBe('--event-custom-ab12cd34');
    expect(eventColor('CHEMOTHERAPY')).toBe('var(--event-CHEMOTHERAPY, var(--chart-event))');
    expect(eventColor('custom:ab12cd34')).toBe('var(--event-custom-ab12cd34, var(--chart-event))');
    expect(eventColor()).toBe('var(--chart-event)');
  });
});
