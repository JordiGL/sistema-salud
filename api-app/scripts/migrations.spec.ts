import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect } from 'vitest';

const folder = join(import.meta.dirname, '..', 'prisma', 'migrations');
const sql = readdirSync(folder, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) =>
    readFileSync(join(folder, entry.name, 'migration.sql'), 'utf8'),
  )
  .join('\n');

const names = (pattern: RegExp) => [...sql.matchAll(pattern)].map((m) => m[1]);
const dropped = names(/DROP TABLE (?:IF EXISTS )?"([^"]+)"/g);
const renamed = names(/ALTER TABLE "([^"]+)" RENAME TO/g);
const tables = names(/CREATE TABLE (?:IF NOT EXISTS )?"([^"]+)"/g).filter(
  (table) => !dropped.includes(table) && !renamed.includes(table),
);

describe('Row Level Security', () => {
  it('se encuentran las tablas', () => {
    expect(tables).toContain('devices');
    expect(tables.length).toBeGreaterThan(10);
  });

  // Sin ello, la Data API de Supabase podría leerla y escribirla.
  it.each(tables)('%s lo tiene activado', (table) => {
    expect(sql).toContain(`ALTER TABLE "${table}" ENABLE ROW LEVEL SECURITY;`);
  });
});
