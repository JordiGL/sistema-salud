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
  // Redondeo a dos decimales: 65.4 - 66.1 no debe salir como -0.7000000000000028.
  const change = data.length < 2 ? null : Math.round((last - data[data.length - 2]) * 100) / 100;
  return { last, change };
}
