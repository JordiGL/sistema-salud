import { afterAll, describe, it, expect } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { localValues } from './local-env.js';

const dir = mkdtempSync(join(tmpdir(), 'vitalai-env-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const file = (name: string, url: string) => {
  const path = join(dir, name);
  writeFileSync(path, `DATABASE_URL="${url}"\nDIRECT_URL="${url}"\n`);
  return path;
};

describe('localValues', () => {
  it('devuelve las variables de una base local', () => {
    const url = 'postgresql://u:p@127.0.0.1:5433/vitalai';
    expect(localValues(file('ok', url)).DATABASE_URL).toBe(url);
  });

  it('se para si falta el archivo o apunta fuera', () => {
    expect(() => localValues(join(dir, 'no-existe'))).toThrow('db:up');
    const remote = 'postgresql://u:p@db.example.com:5432/postgres';
    expect(() => localValues(file('remote', remote))).toThrow('no apunta');
  });
});
