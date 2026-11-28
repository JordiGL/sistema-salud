// Prisma 5 cargaba el .env por su cuenta; desde Prisma 7 lo hacemos nosotros.
// En Vercel no hay .env: las variables ya vienen del entorno.
try {
  process.loadEnvFile();
} catch {
  // Sin .env.
}
