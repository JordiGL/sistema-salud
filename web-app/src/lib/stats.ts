export interface ChartStats {
  min: number;
  max: number;
  avg: number;
}

export function calculateStats(
  data: (number | null | undefined)[],
  avgDecimals = 0
): ChartStats | null {
  if (!data || data.length === 0) return null;

  // Solo números válidos
  const validData = data.filter(
    (n): n is number => typeof n === "number" && !isNaN(n)
  );

  if (validData.length === 0) return null;

  const min = Math.min(...validData);
  const max = Math.max(...validData);
  const sum = validData.reduce((a, b) => a + b, 0);
  const factor = 10 ** avgDecimals;
  const avg = Math.round((sum / validData.length) * factor) / factor;

  return { min, max, avg };
}

/** El valor más reciente y cuánto ha cambiado respecto al anterior (null si solo hay uno). */
export function lastChange(data: number[]): { last: number; change: number | null } | null {
  if (data.length === 0) return null;
  const last = data[data.length - 1];
  return { last, change: data.length < 2 ? null : valueChange(last, data[data.length - 2]) };
}

const decimals = (value: number) => String(value).split('.')[1]?.length ?? 0;

/**
 * Lo que cambia un valor respecto al anterior, con los decimales que traen ellos:
 * 65.4 - 66.1 no debe salir como -0.7000000000000028, ni 0.015 - 0.012 como 0.
 */
export function valueChange(value: number | null, previous: number | null): number | null {
  if (value === null || previous === null) return null;
  return Number((value - previous).toFixed(Math.max(decimals(value), decimals(previous))));
}
