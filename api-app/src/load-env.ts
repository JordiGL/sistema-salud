// Prisma 5 cargaba el .env por su cuenta; desde Prisma 7 lo hacemos nosotros.
// En Vercel no hay .env: las variables ya vienen del entorno.
// ENV_FILE lo pone `npm run start:dev` o `start:real` (scripts/start.ts).
const file = process.env.ENV_FILE;
try {
  process.loadEnvFile(file ?? '.env');
} catch (error) {
  // Sin .env no pasa nada; si se pidió un archivo concreto y falta, mejor no arrancar.
  if (file) throw error;
}
