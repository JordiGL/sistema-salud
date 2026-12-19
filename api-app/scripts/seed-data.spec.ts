import { describe, it, expect } from 'vitest';
import { seedData } from './seed-data.js';
import { parseThresholds } from '../src/settings/business/thresholds.js';
import { toCustomMeasure } from '../src/settings/business/custom-measures.js';
import { computeStatuses } from '../src/settings/business/metric-status.js';

const NOW = new Date('2026-12-19T15:00:00Z');
const data = seedData(NOW);
const config = parseThresholds(
  data.settings.find((s) => s.key === 'clinical_thresholds')!.value,
);
const statuses = computeStatuses(
  data.metrics.map((m, i) => ({ ...m, id: String(i) })),
  config,
  data.customMeasures.map(toCustomMeasure),
);
const last = (key: string) => {
  const index = data.metrics.findLastIndex((m) =>
    key === 'ca125' || key === 'weight'
      ? m[key] !== null
      : m.values?.[key] !== undefined,
  );
  return statuses.get(String(index))?.[key as 'weight'];
};

describe('datos ficticios', () => {
  it('son siempre los mismos y ninguno está en el futuro', () => {
    expect(seedData(NOW)).toEqual(data);
    for (const m of [...data.metrics, ...data.events]) {
      expect(m.createdAt.getTime()).toBeLessThanOrEqual(NOW.getTime());
    }
  });

  it('solo usa correos de ejemplo', () => {
    for (const user of data.users) expect(user.email).toMatch(/@example\.com$/);
  });

  it('provoca avisos por límites, por tendencia y por los dos', () => {
    expect(last('ca125')).toBe('warning'); // subida y límite
    expect(last('weight')).not.toBe('normal'); // bajada
    expect(last('custom:c0e57e01')).toBe('danger'); // colesterol alto
    expect(last('custom:c2ea7101')).not.toBe('normal');
    const all = [...statuses.values()];
    expect(all.some((s) => s.systolic === 'danger')).toBe(true);
    expect(all.some((s) => s.spo2 !== 'normal')).toBe(true);
  });
});
