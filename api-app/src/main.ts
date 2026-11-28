import './load-env.js';
import { HttpAdapterHost, NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { ValidationPipe } from '@nestjs/common';
import { DatabaseExceptionFilter } from './health/persistence/database-exception.filter.js';
import { ErrorLoggingFilter } from './common/error-logging.filter.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.useGlobalPipes(new ValidationPipe({ transform: true }));
  const { httpAdapter } = app.get(HttpAdapterHost);
  // El filtro general va primero: Nest usa el más específico que encaje.
  app.useGlobalFilters(
    new ErrorLoggingFilter(httpAdapter),
    new DatabaseExceptionFilter(httpAdapter),
  );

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
