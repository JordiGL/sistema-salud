'use client';

import { createContext, useContext } from 'react';
import { MEASURES, type Measure } from '@/lib/measures';

// Sin proveedor (p. ej. en los tests de componentes), todas.
const MeasuresContext = createContext<readonly Measure[]>(MEASURES);

/** Medidas del perfil abierto, cargadas por el servidor antes de pintar. */
export function MeasuresProvider({ measures, children }: { measures: readonly Measure[]; children: React.ReactNode }) {
  return <MeasuresContext.Provider value={measures}>{children}</MeasuresContext.Provider>;
}

export function useMeasures(): readonly Measure[] {
  return useContext(MeasuresContext);
}

export function useHasMeasure(measure: Measure): boolean {
  return useMeasures().includes(measure);
}
