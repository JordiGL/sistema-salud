// El SQL de una migración nueva (MEJORAS-26). Sin dependencias, para probarlo.

/** Lo que devuelve `prisma migrate diff` cuando no hay cambios. */
export const isEmptyMigration = (sql: string): boolean =>
  sql.split('\n').every((line) => !line.trim() || line.startsWith('--'));

/** Las tablas nuevas llevan Row Level Security, como el resto (la Data API de Supabase no las ve). */
export function withRowLevelSecurity(sql: string): string {
  const tables = [...sql.matchAll(/^CREATE TABLE "([^"]+)"/gm)].map(
    (m) => m[1],
  );
  if (tables.length === 0) return sql;
  const lines = tables.map(
    (t) => `ALTER TABLE "${t}" ENABLE ROW LEVEL SECURITY;`,
  );
  return `${sql.trimEnd()}\n\n-- Como el resto de tablas: la Data API de Supabase no puede leer ni escribir.\n${lines.join('\n')}\n`;
}

/** `20261219143000_nombre`: la fecha primero, para que se apliquen en orden. */
export function migrationFolder(name: string | undefined, now: Date): string {
  if (!name || !/^[a-z0-9_]+$/.test(name)) {
    throw new Error(
      'Indica el nombre en minúsculas, sin espacios: npm run db:migrate -- --name anadir_algo',
    );
  }
  return `${now.toISOString().replace(/\D/g, '').slice(0, 14)}_${name}`;
}
