import { describe, it, expect } from 'vitest';
import {
  isEmptyMigration,
  migrationFolder,
  withRowLevelSecurity,
} from './local-db-migration.js';

describe('migración nueva', () => {
  it('reconoce que no hay cambios', () => {
    expect(isEmptyMigration('-- This is an empty migration.\n')).toBe(true);
    expect(isEmptyMigration('ALTER TABLE "a" ADD COLUMN "b" TEXT;')).toBe(
      false,
    );
  });

  it('activa Row Level Security en las tablas nuevas', () => {
    const sql = withRowLevelSecurity(
      'CREATE TABLE "cosas" (\n  "id" TEXT\n);\n',
    );
    expect(sql).toContain('ALTER TABLE "cosas" ENABLE ROW LEVEL SECURITY;');
    const alter = 'ALTER TABLE "a" ADD COLUMN "b" TEXT;\n';
    expect(withRowLevelSecurity(alter)).toBe(alter);
  });

  it('pone la fecha delante y exige un nombre válido', () => {
    const now = new Date('2026-12-19T14:30:05Z');
    expect(migrationFolder('anadir_algo', now)).toBe(
      '20261219143005_anadir_algo',
    );
    expect(() => migrationFolder(undefined, now)).toThrow();
    expect(() => migrationFolder('../fuera', now)).toThrow();
  });
});
