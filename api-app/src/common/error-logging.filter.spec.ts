import {
  describe,
  it,
  expect,
  vi,
  beforeEach,
  afterEach,
  type MockInstance,
} from 'vitest';
import { ArgumentsHost, BadRequestException } from '@nestjs/common';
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
});
