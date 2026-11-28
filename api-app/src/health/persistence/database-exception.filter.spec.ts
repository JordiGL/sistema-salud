import { ArgumentsHost } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { DatabaseExceptionFilter } from './database-exception.filter';

const prismaError = (code: string) =>
  new Prisma.PrismaClientKnownRequestError('error', {
    code,
    clientVersion: 'test',
  });

describe('DatabaseExceptionFilter', () => {
  let json: jest.Mock;
  let status: jest.Mock;
  let host: ArgumentsHost;

  beforeEach(() => {
    json = jest.fn();
    status = jest.fn().mockReturnValue({ json });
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
