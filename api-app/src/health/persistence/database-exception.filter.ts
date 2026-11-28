import { ArgumentsHost, Catch, HttpStatus } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import type { Response } from 'express';
import { Prisma } from '../../generated/prisma/client.js';

/**
 * Traduce los errores conocidos de Prisma a respuestas HTTP en lugar de un 500.
 * - P2025: el registro no existe (update/delete) → 404.
 * - P2023: id con formato inválido → 400.
 */
@Catch(Prisma.PrismaClientKnownRequestError)
export class DatabaseExceptionFilter extends BaseExceptionFilter {
  catch(exception: Prisma.PrismaClientKnownRequestError, host: ArgumentsHost) {
    const status = PRISMA_STATUS[exception.code];
    if (!status) return super.catch(exception, host);

    const response = host.switchToHttp().getResponse<Response>();
    response.status(status).json({
      statusCode: status,
      message:
        status === HttpStatus.NOT_FOUND
          ? 'Registro no encontrado'
          : 'Petición inválida',
    });
  }
}

const PRISMA_STATUS: Record<string, HttpStatus> = {
  P2025: HttpStatus.NOT_FOUND,
  P2023: HttpStatus.BAD_REQUEST,
};
