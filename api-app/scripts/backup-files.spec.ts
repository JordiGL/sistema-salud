import { describe, it, expect } from 'vitest';
import {
  backupName,
  backupsToDelete,
  decryptBackup,
  encryptBackup,
} from './backup-files.js';

describe('copias cifradas', () => {
  it('se descifran con la misma contraseña y no se ve el contenido', () => {
    const file = encryptBackup('{"peso":65,"nota":"revisión"}', 'clave larga');
    expect(file.toString('utf8')).not.toContain('peso');
    expect(decryptBackup(file, 'clave larga')).toBe(
      '{"peso":65,"nota":"revisión"}',
    );
  });

  it('rechaza otra contraseña, un archivo alterado o uno que no es una copia', () => {
    const file = encryptBackup('datos', 'clave larga');
    expect(() => decryptBackup(file, 'otra')).toThrow('Contraseña incorrecta');
    file[file.length - 1] ^= 1;
    expect(() => decryptBackup(file, 'clave larga')).toThrow(
      'Contraseña incorrecta',
    );
    expect(() => decryptBackup(Buffer.from('hola'), 'clave larga')).toThrow(
      'no es una copia',
    );
  });
});

describe('limpieza de copias antiguas', () => {
  const at = (iso: string) => backupName(new Date(iso));

  it('guarda la última de cada día reciente y la última de cada mes antiguo', () => {
    const names = [
      at('2026-12-03T08:00:00Z'),
      at('2026-12-03T20:00:00Z'),
      at('2026-12-02T20:00:00Z'),
      at('2026-09-10T20:00:00Z'),
      at('2026-09-25T20:00:00Z'),
      at('2026-08-31T20:00:00Z'),
      'otro-archivo.txt',
    ];
    expect(
      backupsToDelete(names, new Date('2026-12-03T21:00:00Z')).sort(),
    ).toEqual([at('2026-09-10T20:00:00Z'), at('2026-12-03T08:00:00Z')].sort());
  });
});
