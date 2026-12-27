import type { DashboardTab } from '@/components/charts/chart-configs';
import { CHART_MEASURE, type ProfileMeasure } from '@/lib/measures';
import { isCustomKey, type CustomKey } from '@/lib/custom-measures';
import type { AppModule } from '@/components/modules-provider';

/** Parámetro de la dirección con la pantalla abierta (`/es?seccion=peso`). */
export const SECTION_PARAM = 'seccion';

/** Valor de la dirección de cada pantalla; Registros es la de por defecto y no lleva parámetro. */
const SECTION_VALUE = {
  history: null,
  new: 'nuevo',
  bp: 'tension',
  pulse: 'pulso',
  spo2: 'spo2',
  ca125: 'ca125',
  weight: 'peso',
  glucose: 'glucosa',
  hba1c: 'hba1c',
  temperature: 'temperatura',
  bodyFat: 'grasa',
  muscleMass: 'musculo',
  bodyWater: 'agua',
  basalMetabolism: 'metabolismo',
  settings: 'ajustes',
} as const satisfies Record<Exclude<DashboardTab, CustomKey>, string | null>;

export const sectionValue = (tab: DashboardTab): string | null => (isCustomKey(tab) ? tab : SECTION_VALUE[tab]);

/**
 * Pantalla que pide la dirección. Si no existe, o es una gráfica que la cuenta no tiene
 * (módulo Gráficas desactivado) o de una medida que el perfil no lleva, se abre Registros.
 */
export function parseSection(
  value: string | null | undefined,
  measures: readonly ProfileMeasure[],
  modules: readonly AppModule[],
): DashboardTab {
  // Las medidas propias van con su clave: `?seccion=custom:1a2b3c4d`.
  if (isCustomKey(value)) return modules.includes('charts') && measures.includes(value) ? value : 'history';
  const tab = (Object.keys(SECTION_VALUE) as (keyof typeof SECTION_VALUE)[]).find((key) => SECTION_VALUE[key] === value);
  if (!tab) return 'history';
  if (tab in CHART_MEASURE) {
    if (!modules.includes('charts')) return 'history';
    if (!measures.includes(CHART_MEASURE[tab as keyof typeof CHART_MEASURE])) return 'history';
  }
  return tab;
}

/** Parámetro para abrir ya el formulario de nuevo registro (`/es?nuevo=1`), si la cuenta puede editar. */
export const NEW_ENTRY_PARAM = 'nuevo';

/** Parámetro con la pestaña de Ajustes (`/es?seccion=ajustes&pestana=cuenta`). */
export const SETTINGS_TAB_PARAM = 'pestana';

const SETTINGS_TAB_VALUE = {
  thresholds: 'umbrales',
  report: 'informe',
  notifications: 'notificaciones',
  family: 'perfiles',
  devices: 'base',
  lists: 'listas',
  appearance: 'apariencia',
  account: 'cuenta',
} as const;
export type SettingsTabId = keyof typeof SETTINGS_TAB_VALUE;

export const settingsTabValue = (tab: SettingsTabId): string => SETTINGS_TAB_VALUE[tab];

/**
 * Pestaña de Ajustes que pide la dirección. Acepta también los nombres internos
 * (`account`, `family`…) del antiguo `?ajustes=`, que ya no se genera pero puede estar en
 * enlaces guardados. Undefined si no existe: se abre la primera pestaña disponible.
 */
export function parseSettingsTab(value: string | null | undefined): SettingsTabId | undefined {
  const tabs = Object.keys(SETTINGS_TAB_VALUE) as SettingsTabId[];
  return tabs.find((tab) => tab === value || SETTINGS_TAB_VALUE[tab] === value);
}
