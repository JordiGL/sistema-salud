import { beforeEach, describe, expect, it, vi } from 'vitest';
import { POST } from './route';

vi.mock('@/lib/session', () => ({
  API_URL: 'http://api',
  SESSION_COOKIE: 'session',
  getSessionToken: () => Promise.resolve('token'),
  sessionCookieOptions: (maxAge: number) => ({ maxAge, path: '/' }),
}));

const api = vi.fn(() => Promise.resolve(new Response(null, { status: 204 })));
const request = (body?: object) =>
  new Request('http://web/api/auth/logout', { method: 'POST', body: body && JSON.stringify(body) });

describe('cerrar sesión', () => {
  beforeEach(() => {
    api.mockClear();
    vi.stubGlobal('fetch', api);
  });

  it('normalmente anula la sesión en la API (todos los dispositivos) y borra la cookie', async () => {
    const response = await POST(request());
    expect(api).toHaveBeenCalledWith('http://api/auth/logout', expect.objectContaining({ method: 'POST' }));
    expect(response.cookies.get('session')?.value).toBe('');
  });

  it('solo en este dispositivo: borra la cookie sin avisar a la API', async () => {
    const response = await POST(request({ scope: 'device' }));
    expect(api).not.toHaveBeenCalled();
    expect(response.cookies.get('session')?.value).toBe('');
  });
});
