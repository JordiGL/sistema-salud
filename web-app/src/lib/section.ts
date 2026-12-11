import type { DashboardTab } from '@/components/charts/chart-configs';
import { CHART_MEASURE, type Measure } from '@/lib/measures';
import type { AppModule } from '@/components/modules-provider';

/** Parámetro de la dirección con la pantalla abierta (`/es?seccion=peso`). */
export const SECTION_PARAM = 'seccion';

/** Valor de la dirección de cada pantalla; Registros es la de por defecto y no lleva parámetro. */
const SECTION_VALUE = {
  history: null,
  bp: 'tension',
  pulse: 'pulso',
  spo2: 'spo2',
  ca125: 'ca125',
  weight: 'peso',
  settings: 'ajustes',
} as const satisfies Record<DashboardTab, string | null>;

export const sectionValue = (tab: DashboardTab): string | null => SECTION_VALUE[tab];

/**
 * Pantalla que pide la dirección. Si no existe, o es una gráfica que la cuenta no tiene
 * (módulo Gráficas desactivado) o de una medida que el perfil no lleva, se abre Registros.
 */
export function parseSection(
  value: string | null | undefined,
  measures: readonly Measure[],
  modules: readonly AppModule[],
): DashboardTab {
  const tab = (Object.keys(SECTION_VALUE) as DashboardTab[]).find((key) => SECTION_VALUE[key] === value);
  if (!tab) return 'history';
  if (tab in CHART_MEASURE) {
    if (!modules.includes('charts')) return 'history';
    if (!measures.includes(CHART_MEASURE[tab as keyof typeof CHART_MEASURE])) return 'history';
  }
  return tab;
}
