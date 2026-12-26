'use client';

import { createContext, useCallback, useContext } from 'react';
import { ALL_MEASURES, type ProfileMeasure } from '@/lib/measures';

const MEASURES_DEFAULT = ALL_MEASURES;
// Sin proveedor (p. ej. en los tests de componentes), todas.
const MeasuresContext = createContext<readonly ProfileMeasure[]>(MEASURES_DEFAULT);
const SetMeasuresContext = createContext<(measures: readonly ProfileMeasure[]) => void>(() => {});

/** Medidas del perfil abierto, cargadas por el servidor antes de pintar. */
export function MeasuresProvider({ measures, onChange, children }: {
  measures: readonly ProfileMeasure[];
  onChange?: (measures: readonly ProfileMeasure[]) => void;
  children: React.ReactNode;
}) {
  const setMeasures = useCallback((next: readonly ProfileMeasure[]) => onChange?.(next), [onChange]);
  return (
    <SetMeasuresContext.Provider value={setMeasures}>
      <MeasuresContext.Provider value={measures}>{children}</MeasuresContext.Provider>
    </SetMeasuresContext.Provider>
  );
}

export function useMeasures(): readonly ProfileMeasure[] {
  return useContext(MeasuresContext);
}

/**
 * Aplica las medidas activas del perfil abierto sin pedir la página otra vez: `router.refresh()`
 * recargaría entera la página si mientras tanto se cierra una ventana o se cambia de pantalla.
 */
export function useSetMeasures(): (measures: readonly ProfileMeasure[]) => void {
  return useContext(SetMeasuresContext);
}

export function useHasMeasure(measure: ProfileMeasure): boolean {
  return useMeasures().includes(measure);
}
