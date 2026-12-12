// Copia las reglas de permisos de la API a la web (MEJORAS-15). La copia no se edita a mano:
// se cambia en api-app y se ejecuta `npm run sync:permissions`. Un test lo comprueba.
import { copyFileSync, mkdirSync } from 'node:fs';

mkdirSync(new URL('../src/lib/permissions/', import.meta.url), { recursive: true });
copyFileSync(
  new URL('../../api-app/src/permissions/abilities.ts', import.meta.url),
  new URL('../src/lib/permissions/abilities.ts', import.meta.url),
);
console.log('Reglas de permisos copiadas de la API.');
