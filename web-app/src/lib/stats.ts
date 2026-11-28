export interface ChartStats {
  min: number;
  max: number;
  avg: number;
}

export function calculateStats(
  data: (number | null | undefined)[]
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
  const avg = Math.round(sum / validData.length);

  return { min, max, avg };
}
