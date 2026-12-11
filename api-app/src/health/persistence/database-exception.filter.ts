import { ArgumentsHost, Catch, HttpStatus } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import type { Request, Response } from 'express';
import { logServerError } from '../../common/error-logging.filter.js';
import { Prisma } from '../../generated/prisma/client.js';

/**
 * Traduce los errores conocidos de Prisma a respuestas HTTP en lugar de un 500.
 * - P2025: el registro no existe (update/delete) → 404.
 * - P2023: id con formato inválido → 400.
 * - P2002: el id ya existe (p. ej. un clientId que ya está en otro perfil) → 409.
 */
@Catch(Prisma.PrismaClientKnownRequestError)
export class DatabaseExceptionFilter extends BaseExceptionFilter {
  catch(exception: Prisma.PrismaClientKnownRequestError, host: ArgumentsHost) {
    const status = PRISMA_STATUS[exception.code];
    const response = host.switchToHttp().getResponse<Response>();

    // Otros errores de la base de datos: se registran y se responde 500 genérico.
    if (!status) {
      logServerError(exception, host.switchToHttp().getRequest<Request>());
      response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
        statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
        message: 'Error interno',
      });
      return;
    }

    response.status(status).json({
      statusCode: status,
      message: PRISMA_MESSAGE[status] ?? 'Petición inválida',
    });
  }
}

const PRISMA_STATUS: Record<string, HttpStatus> = {
  P2025: HttpStatus.NOT_FOUND,
  P2023: HttpStatus.BAD_REQUEST,
  P2002: HttpStatus.CONFLICT,
};

const PRISMA_MESSAGE: Partial<Record<HttpStatus, string>> = {
  [HttpStatus.NOT_FOUND]: 'Registro no encontrado',
  [HttpStatus.CONFLICT]: 'El registro ya existe',
};
