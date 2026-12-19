'use client';

import { createContext, useContext } from 'react';
import { ALL_MEASURES, type ProfileMeasure } from '@/lib/measures';

const MEASURES_DEFAULT = ALL_MEASURES;
// Sin proveedor (p. ej. en los tests de componentes), todas.
const MeasuresContext = createContext<readonly ProfileMeasure[]>(MEASURES_DEFAULT);

/** Medidas del perfil abierto, cargadas por el servidor antes de pintar. */
export function MeasuresProvider({ measures, children }: { measures: readonly ProfileMeasure[]; children: React.ReactNode }) {
  return <MeasuresContext.Provider value={measures}>{children}</MeasuresContext.Provider>;
}

export function useMeasures(): readonly ProfileMeasure[] {
  return useContext(MeasuresContext);
}

export function useHasMeasure(measure: ProfileMeasure): boolean {
  return useMeasures().includes(measure);
}
