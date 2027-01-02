import type { ExtraMeasure } from '@/lib/extra-measures';
import type { CustomKey } from '@/lib/custom-measures';

export type MeasurementContext = 'exercise' | 'drainage' | 'chemo' | 'stress';
export type WeightLocation = 'home' | 'pharmacy' | 'cap' | 'ico' | 'other';

export interface CreateMetricDto {
    bloodPressure?: string;
    measurementContext?: MeasurementContext;
    weightLocation?: WeightLocation;
    notes?: string;
    pulse?: number;
    spo2?: number;
    weight?: number;
    ca125?: number;
    /** Medidas de serie nuevas (glucosa, temperatura…): `{ glucose: 104 }`. */
    values?: Partial<Record<ExtraMeasure | CustomKey, number>>;
    /** «bluetooth»: medida con un aparato desde la app. Sin indicar, a mano. «document»: leída del PDF de un análisis. */
    source?: 'manual' | 'bluetooth' | 'device' | 'document';
    sourceName?: string | null;
    /** Qué aparato midió cada valor: `{ glucose: 'Contour' }`. Para leerlo, `sourcesOf` (lib/source.ts). */
    sources?: Record<string, string> | null;
}

export interface Metric extends CreateMetricDto {
    id: string;
    createdAt: string;
    /** Cuenta que lo apuntó (null en los anteriores). */
    createdById?: string | null;
}

export interface MetricsFilters {
  /** De las mediciones de una base, solo las de los últimos días indicados. */
  deviceDays?: number;
  range?: "7d" | "15d" | "30d" | "all";
  context?: string;
  location?: string;
}

export interface HealthEvent {
    id: string;
    date: string;
    createdAt: string;
    createdById?: string | null;
    type: string;
    notes?: string;
}

/**
 * Lo que acaba de cambiar al guardar, editar o borrar: así la pantalla se actualiza sin
 * volver a pedir todos los registros. Sin él (p. ej. tras enviar lo guardado sin conexión),
 * se recarga todo.
 */
export type DataChange =
  | { kind: 'metric'; saved: Metric }
  | { kind: 'event'; saved: HealthEvent }
  | { kind: 'metric' | 'event'; deletedId: string };
