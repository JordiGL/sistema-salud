// En Windows, si la terminal abre el proyecto como "c:\..." (unidad en minúscula),
// Vitest carga dos copias de sí mismo y falla con "reading 'config'".
// Normalizamos la letra de unidad antes de arrancarlo.
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const cwd = process.cwd().replace(/^[a-z]:/, (d) => d.toUpperCase());
process.chdir(cwd);

await import(pathToFileURL(join(cwd, 'node_modules', 'vitest', 'vitest.mjs')).href);
