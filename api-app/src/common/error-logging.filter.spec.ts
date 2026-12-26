import {
  describe,
  it,
  expect,
  vi,
  beforeEach,
  afterEach,
  type MockInstance,
} from 'vitest';
import {
  ArgumentsHost,
  BadRequestException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ErrorLoggingFilter } from './error-logging.filter.js';

function makeHost(path = '/metrics') {
  const response = { status: vi.fn().mockReturnThis(), json: vi.fn() };
  const request = {
    method: 'POST',
    path,
    body: { pulse: 130, notes: 'dato de salud' },
  };
  const host = {
    switchToHttp: () => ({
      getRequest: () => request,
      getResponse: () => response,
    }),
  } as unknown as ArgumentsHost;
  return { host, response };
}

describe('ErrorLoggingFilter', () => {
  let log: MockInstance<typeof console.error>;
  beforeEach(() => {
    log = vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => log.mockRestore());

  it('registra el error en JSON sin el cuerpo de la petición y responde 500 genérico', () => {
    const { host, response } = makeHost();
    new ErrorLoggingFilter().catch(new Error('fallo de conexión'), host);

    expect(response.status).toHaveBeenCalledWith(500);
    expect(response.json).toHaveBeenCalledWith({
      statusCode: 500,
      message: 'Error interno',
    });

    const line = String(log.mock.calls[0][0]);
    expect(JSON.parse(line)).toMatchObject({
      level: 'error',
      method: 'POST',
      path: '/metrics',
      message: 'fallo de conexión',
    });
    expect(line).not.toContain('dato de salud');
    expect(line).not.toContain('130');
  });

  it('de un error de validación de Prisma no registra los valores', () => {
    const { host } = makeHost();
    const error = new Error(
      'Invalid `create()` invocation:\n{ data: { notes: "dato de salud" } }',
    );
    error.name = 'PrismaClientValidationError';
    new ErrorLoggingFilter().catch(error, host);

    const line = String(log.mock.calls[0][0]);
    expect(line).not.toContain('dato de salud');
    const { stack } = JSON.parse(line) as { stack: string };
    expect(stack).toContain('error-logging.filter.spec');
  });

  it('no registra los errores esperados (4xx)', () => {
    const { host } = makeHost();
    const filter = new ErrorLoggingFilter();
    // BaseExceptionFilter necesita el adaptador HTTP; aquí basta con que no registre.
    vi.spyOn(
      Object.getPrototypeOf(ErrorLoggingFilter.prototype),
      'catch',
    ).mockImplementation(() => undefined);
    filter.catch(new BadRequestException('mal'), host);
    expect(log).not.toHaveBeenCalled();
  });

  it('un 5xx lanzado por la API conserva su código y mensaje, y se registra', () => {
    const { host, response } = makeHost('/notifications/public-key');
    const superCatch = vi
      .spyOn(Object.getPrototypeOf(ErrorLoggingFilter.prototype), 'catch')
      .mockImplementation(() => undefined);
    const error = new ServiceUnavailableException(
      'Notificaciones no configuradas',
    );

    new ErrorLoggingFilter().catch(error, host);

    expect(superCatch).toHaveBeenCalledWith(error, host); // respuesta normal: 503 con su mensaje
    expect(response.status).not.toHaveBeenCalled();
    expect(JSON.parse(String(log.mock.calls[0][0]))).toMatchObject({
      path: '/notifications/public-key',
      message: 'Notificaciones no configuradas',
    });
  });
});
