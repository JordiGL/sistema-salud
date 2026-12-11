/**
 * Partes de la app que el administrador puede activar o desactivar para cada cuenta.
 * Por defecto están todas activadas; los administradores las tienen siempre todas.
 */
export const MODULES = [
  'alerts', // Alertas y recordatorios (notificaciones push)
  'exports', // Descargas CSV, XML y JSON
  'report', // Informe para el médico
  'thresholds', // Umbrales de aviso y alerta
  'charts', // Gráficas
  'devices', // Base en casa (MEJORAS-11)
] as const;
export type AppModule = (typeof MODULES)[number];

export function isModule(value: string): value is AppModule {
  return (MODULES as readonly string[]).includes(value);
}

/** Módulos activos de una cuenta, según los que tiene desactivados. */
export function enabledModules(
  isAdmin: boolean,
  disabled: readonly string[],
): AppModule[] {
  return isAdmin ? [...MODULES] : MODULES.filter((m) => !disabled.includes(m));
}
