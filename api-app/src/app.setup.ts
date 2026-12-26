import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { DatabaseExceptionFilter } from './health/persistence/database-exception.filter.js';
import { ErrorLoggingFilter } from './common/error-logging.filter.js';

/** Validación (estricta) y filtros de errores: los mismos en producción y en los tests HTTP. */
export function configureApp(app: INestApplication): void {
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      // Solo pasan los campos que declaran los DTO; uno desconocido da 400 (no llega a Prisma).
      whitelist: true,
      forbidNonWhitelisted: true,
    }),
  );
  const { httpAdapter } = app.get(HttpAdapterHost);
  // No decir con qué está hecha.
  const server = httpAdapter.getInstance<{ disable(setting: string): void }>();
  server.disable('x-powered-by');
  // El filtro general va primero: Nest usa el más específico que encaje.
  app.useGlobalFilters(
    new ErrorLoggingFilter(httpAdapter),
    new DatabaseExceptionFilter(httpAdapter),
  );
}
