import {
  ArgumentsHost,
  Catch,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import type { Request, Response } from 'express';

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
      message: error.message,
      stack: error.stack?.split('\n').slice(0, 8).join('\n'),
    }),
  );
}

/**
 * Errores no previstos (500): se registran y se responde un mensaje genérico, sin detalles.
 * Los HttpException (400, 401, 404…) siguen su camino normal sin registrarse.
 */
@Catch()
export class ErrorLoggingFilter extends BaseExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    if (
      exception instanceof HttpException &&
      exception.getStatus() < Number(HttpStatus.INTERNAL_SERVER_ERROR)
    ) {
      return super.catch(exception, host);
    }

    const http = host.switchToHttp();
    logServerError(exception, http.getRequest<Request>());
    http.getResponse<Response>().status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      message: 'Error interno',
    });
  }
}
