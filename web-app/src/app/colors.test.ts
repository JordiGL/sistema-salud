import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ACCENTS } from '@/config/accent';
import { TONES } from '@/config/tone';

type Rgb = number[];
const WHITE = [1, 1, 1];
const BLACK = [0, 0, 0];

const rgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
/** Como `color-mix(in srgb, a share, b)`. */
const mix = (a: Rgb, share: number, b: Rgb): Rgb => a.map((v, i) => v * share + b[i] * (1 - share));
const luminance = (color: Rgb) => {
  const [r, g, b] = color.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: Rgb, b: Rgb) => {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
};

/** Una muestra de todos los colores que se pueden elegir. */
const STEPS = [0, 0.25, 0.5, 0.75, 1];
const ANY_COLOR: Rgb[] = STEPS.flatMap((r) => STEPS.flatMap((g) => STEPS.map((b) => [r, g, b])));

/** Las variables de color que define cada selector. */
const rules = new Map<string, Record<string, string>>();
for (const file of ['globals', 'tones', 'accents']) {
  const css = readFileSync(join(__dirname, `${file}.css`), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  for (const [, selectors, body] of css.matchAll(/([^{};]+)\{([^{}]*)\}/g)) {
    const colors = Object.fromEntries([...body.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1], m[2]]));
    for (const selector of selectors.split(',').map((s) => s.trim())) rules.set(selector, { ...rules.get(selector), ...colors });
  }
}
const colorsOf = (tone: string, accent: string, dark: boolean) => {
  const pick = (attr: string) => ({ ...rules.get(attr), ...rules.get(dark ? `.dark${attr}` : `${attr}:not(.dark)`) });
  const all = { ...rules.get(':root'), ...(dark && rules.get('.dark')), ...pick(`[data-tone="${tone}"]`), ...pick(`[data-accent="${accent}"]`) };
  return (name: string) => rgb((all as Record<string, string>)[name]);
};

describe.each(TONES)('contraste con el tono «%s»', (tone) => {
  it.each([['claro', false], ['oscuro', true]] as const)('en %s', (_, dark) => {
    const color = colorsOf(tone, 'blue', dark);
    for (const level of ['metric-warning', 'metric-alert']) {
      // La etiqueta de aviso o alerta (`StatusChip`).
      const text = mix(color(level), 0.8, color('foreground'));
      expect(contrast(text, mix(color(level), 0.15, color('card'))), level).toBeGreaterThanOrEqual(4.5);
    }
    // El nombre de un evento en su tarjeta (`EventCard`), con cualquier color.
    for (const event of ANY_COLOR) {
      expect(contrast(mix(event, 0.3, color('foreground')), mix(event, 0.12, color('card'))), `evento ${event}`).toBeGreaterThanOrEqual(4.5);
    }
    // Los contadores (`Badge tone="count"`).
    expect(contrast(color('muted-foreground'), color('card'))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(color('foreground'), color('muted-strong'))).toBeGreaterThanOrEqual(4.5);
    for (const accent of ACCENTS) {
      // Los botones, también con el ratón encima (`hover` en tailwind.config.ts).
      const button = colorsOf(tone, accent, dark);
      for (const share of [1, 0.88]) {
        for (const name of ['primary', 'btn-save']) {
          expect(contrast(button(`${name}-foreground`), mix(button(name), share, BLACK)), accent).toBeGreaterThanOrEqual(4.5);
        }
        expect(contrast(WHITE, mix(button('destructive'), share, BLACK))).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  if (tone !== 'blue') {
    it('define el gris de la pantalla abierta en el menú', () => {
      for (const selector of [`[data-tone="${tone}"]`, `.dark[data-tone="${tone}"]`]) expect(rules.get(selector)).toHaveProperty('muted-strong');
    });
  }
});
