import { describe, it, expect } from 'vitest';
import {
  assertSafeCommand,
  isDestructive,
  isLocalUrl,
} from './local-db-guard.js';

const LOCAL = 'postgresql://postgres:x@127.0.0.1:5433/vitalai';
const REMOTE = 'postgresql://postgres:x@db.example.supabase.co:5432/postgres';

describe('isLocalUrl', () => {
  it('solo acepta este ordenador', () => {
    expect(isLocalUrl(LOCAL)).toBe(true);
    expect(isLocalUrl('postgresql://u:p@localhost/vitalai')).toBe(true);
    expect(isLocalUrl(REMOTE)).toBe(false);
  });

  it('ante la duda, no', () => {
    expect(isLocalUrl(undefined)).toBe(false);
    expect(isLocalUrl('')).toBe(false);
    expect(isLocalUrl('no es una dirección')).toBe(false);
    expect(isLocalUrl('postgresql://u:p@localhost.example.com/x')).toBe(false);
    expect(isLocalUrl(`${LOCAL}?host=db.example.com`)).toBe(false);
  });
});

describe('assertSafeCommand', () => {
  const prisma = (...args: string[]) => ['node', 'prisma', ...args];

  it('bloquea lo que borra datos si la base no es local', () => {
    for (const args of [
      ['migrate', 'dev'],
      ['migrate', 'reset'],
      ['db', 'push'],
      ['db', 'execute'],
    ]) {
      expect(() => assertSafeCommand(prisma(...args), REMOTE)).toThrow(
        'Bloqueado',
      );
      expect(() => assertSafeCommand(prisma(...args), LOCAL)).not.toThrow();
    }
  });

  it('deja aplicar y consultar migraciones en la base real', () => {
    expect(isDestructive(prisma('migrate', 'deploy'))).toBe(false);
    expect(isDestructive(prisma('migrate', 'status'))).toBe(false);
    expect(isDestructive(prisma('generate'))).toBe(false);
  });
});
