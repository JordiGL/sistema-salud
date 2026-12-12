import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect } from 'vitest';

const read = (...path: string[]) => readFileSync(join(__dirname, ...path), 'utf8').replace(/\r\n/g, '\n');

describe('reglas de permisos', () => {
  it('son una copia exacta de las de la API (si falla: npm run sync:permissions)', () => {
    expect(read('abilities.ts')).toBe(read('..', '..', '..', '..', 'api-app', 'src', 'permissions', 'abilities.ts'));
  });
});
