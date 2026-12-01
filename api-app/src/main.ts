import './load-env.js';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { configureApp } from './app.setup.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  configureApp(app);

  // 1. CORS: solo los orígenes permitidos.
  // En producción se leen de ALLOWED_ORIGINS (separados por comas).
  const productionOrigins = (
    process.env.ALLOWED_ORIGINS ?? 'https://vitalai-golojodev.vercel.app'
  )
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  app.enableCors({
    origin:
      process.env.NODE_ENV === 'production'
        ? productionOrigins
        : ['http://localhost:3000', 'http://localhost:3001'],
    credentials: true,
  });

  // 2. PORT: Vercel assigna un port via variable d'entorn, no sempre és el 3000
  await app.listen(process.env.PORT || 3000);
}
void bootstrap();
