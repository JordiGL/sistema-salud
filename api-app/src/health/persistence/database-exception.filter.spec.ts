import { describe, it, expect, beforeEach, vi, type Mock } from 'vitest';
import { ArgumentsHost } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import { DatabaseExceptionFilter } from './database-exception.filter.js';

const prismaError = (code: string) =>
  new Prisma.PrismaClientKnownRequestError('error', {
    code,
    clientVersion: 'test',
  });

describe('DatabaseExceptionFilter', () => {
  let json: Mock;
  let status: Mock;
  let host: ArgumentsHost;

  beforeEach(() => {
    json = vi.fn();
    status = vi.fn().mockReturnValue({ json });
    host = {
      switchToHttp: () => ({ getResponse: () => ({ status }) }),
    } as unknown as ArgumentsHost;
  });

  it('responde 404 cuando el registro no existe (P2025)', () => {
    new DatabaseExceptionFilter().catch(prismaError('P2025'), host);
    expect(status).toHaveBeenCalledWith(404);
    expect(json).toHaveBeenCalledWith({
      statusCode: 404,
      message: 'Registro no encontrado',
    });
  });

  it('responde 400 cuando el id no es válido (P2023)', () => {
    new DatabaseExceptionFilter().catch(prismaError('P2023'), host);
    expect(status).toHaveBeenCalledWith(400);
  });
});
