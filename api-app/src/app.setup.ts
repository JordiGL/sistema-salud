import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { DatabaseExceptionFilter } from './health/persistence/database-exception.filter.js';
import { ErrorLoggingFilter } from './common/error-logging.filter.js';

/** Validación y filtros de errores: los mismos en producción y en los tests HTTP. */
export function configureApp(app: INestApplication): void {
  app.useGlobalPipes(new ValidationPipe({ transform: true }));
  const { httpAdapter } = app.get(HttpAdapterHost);
  // El filtro general va primero: Nest usa el más específico que encaje.
  app.useGlobalFilters(
    new ErrorLoggingFilter(httpAdapter),
    new DatabaseExceptionFilter(httpAdapter),
  );
}
