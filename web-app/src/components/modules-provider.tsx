'use client';

import { createContext, useContext } from 'react';

/** Partes de la app que el administrador activa o desactiva por cuenta (ver api-app/src/auth/business/modules.ts). */
export const MODULES = ['alerts', 'exports', 'report', 'thresholds', 'charts', 'devices'] as const;
export type AppModule = (typeof MODULES)[number];

// Sin proveedor (p. ej. en los tests de componentes), todos activos.
const ModulesContext = createContext<readonly AppModule[]>(MODULES);

/** Módulos activos de la cuenta, cargados por el servidor antes de pintar (sin parpadeos). */
export function ModulesProvider({ modules, children }: { modules: readonly AppModule[]; children: React.ReactNode }) {
  return <ModulesContext.Provider value={modules}>{children}</ModulesContext.Provider>;
}

export function useHasModule(module: AppModule): boolean {
  return useContext(ModulesContext).includes(module);
}
