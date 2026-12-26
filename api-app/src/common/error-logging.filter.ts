import {
  ArgumentsHost,
  Catch,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import type { Request, Response } from 'express';

/**
 * Mensaje y pila de un error. El de validación de Prisma cita los valores de la consulta
 * (mediciones, notas): de ese solo queda dónde ha pasado.
 */
function describe(error: Error) {
  const frames = (error.stack ?? '')
    .split('\n')
    .filter((line) => /^\s+at /.test(line));
  if (error.name === 'PrismaClientValidationError') {
    return {
      message: 'Consulta no válida (sin detalles: citan los datos)',
      stack: frames.slice(0, 8).join('\n'),
    };
  }
  return {
    message: error.message,
    stack: error.stack?.split('\n').slice(0, 8).join('\n'),
  };
}

/**
 * Escribe un error inesperado como una línea JSON (fácil de buscar en los logs de Vercel).
 * Nunca incluye el cuerpo ni los parámetros de la petición: podrían llevar datos de salud.
 */
export function logServerError(exception: unknown, request?: Request) {
  const error =
    exception instanceof Error ? exception : new Error(String(exception));
  console.error(
    JSON.stringify({
      level: 'error',
      source: 'api',
      time: new Date().toISOString(),
      method: request?.method,
      // Sin la query (?...): solo la ruta.
      path: request?.path,
      error: error.name,
      ...describe(error),
    }),
  );
}

/**
 * - Errores HTTP lanzados por la API (400, 401, 404, 503…): mantienen su código y mensaje;
 *   los 5xx además se registran.
 * - Errores no previstos: se registran y se responde 500 con un mensaje genérico, sin detalles.
 */
@Catch()
export class ErrorLoggingFilter extends BaseExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const http = host.switchToHttp();

    if (exception instanceof HttpException) {
      if (exception.getStatus() >= Number(HttpStatus.INTERNAL_SERVER_ERROR)) {
        logServerError(exception, http.getRequest<Request>());
      }
      return super.catch(exception, host);
    }

    logServerError(exception, http.getRequest<Request>());
    http.getResponse<Response>().status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      message: 'Error interno',
    });
  }
}
