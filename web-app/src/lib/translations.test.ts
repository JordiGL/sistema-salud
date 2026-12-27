import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import es from '../../messages/es.json';
import ca from '../../messages/ca.json';

const flatten = (obj: object, prefix = ''): string[] =>
  Object.entries(obj).flatMap(([key, value]) =>
    typeof value === 'object' && value !== null ? flatten(value, `${prefix}${key}.`) : [`${prefix}${key}`],
  );

/** Grupos cuyas claves se montan con una variable, p. ej. t(`HealthEvents.types.${type}`). */
const DYNAMIC_PREFIXES = [
  'ExtraMeasures.',
  'ContextOptions.',
  'LocationOptions.',
  'HealthEvents.types.',
  'HistoryFilters.kinds.',
  'HistoryFilters.periods.',
  'Settings.languages.',
  'Settings.tabs.',
  'Admin.moduleNames.',
  'Admin.promote',
  'Admin.reset',
  'Admin.disable',
  'Family.roles.',
  'Family.measureNames.',
  'ProfileAlerts.alerts',
  'ProfileAlerts.reminders',
  'Admin.moduleDescriptions.',
  'Thresholds.metrics.',
  'Thresholds.errors.',
  // Estados de las notificaciones: t(state) y t(errorKey).
  'Notifications.unsupported',
  'Notifications.needs-install',
  'Notifications.denied',
  'Notifications.testError',
  // Accesos directos del manifiesto: MESSAGES[locale].App.shortcutNew.
  'App.shortcut',
  // Repaso de un análisis: el porqué de cada cosa, por su código.
  'LabImport.problems.',
  'LabImport.dateNotes.',
  'LabImport.sections.',
  'LabImport.range.',
  'LabImport.warns.',
  'LabImport.doubts.',
  'LabImport.rowErrors.',
  'LabImport.skipped.',
  'LabImport.errors.',
  'ReportTemplates.errors.',
];

const sourceCode = (() => {
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else if (/\.tsx?$/.test(name) && !/\.test\./.test(name)) files.push(path);
    }
  };
  walk(join(__dirname, '..'));
  return files.map((f) => readFileSync(f, 'utf8')).join('\n');
})();

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Usada si aparece entre comillas la clave completa o lo que queda tras el namespace. */
const isUsed = (key: string) => {
  if (DYNAMIC_PREFIXES.some((prefix) => key.startsWith(prefix))) return true;
  const parts = key.split('.');
  return parts.some((_, i) => new RegExp(`['"\`]${escape(parts.slice(i).join('.'))}['"\`]`).test(sourceCode));
};

describe('traducciones', () => {
  it('castellano y catalán tienen las mismas claves', () => {
    expect(flatten(ca).sort()).toEqual(flatten(es).sort());
  });

  it('no hay claves sin usar', () => {
    expect(flatten(es).filter((key) => !isUsed(key))).toEqual([]);
  });
});
