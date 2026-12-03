import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { GET, POST } from './route';

vi.mock('@/lib/session', () => ({
  API_URL: 'http://api.test',
  SESSION_COOKIE: 'session',
  getSessionToken: async () => 'token',
  sessionCookieOptions: () => ({}),
}));

const call = (handler: typeof GET, path: string[], method = 'GET') =>
  handler(new NextRequest(`http://web.test/api/backend/${path.join('/')}`, { method }), {
    params: Promise.resolve({ path }),
  });

describe('intermediario /api/backend', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    fetchMock.mockReset().mockImplementation(async () => new Response('[]', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it.each([
    [['metrics']],
    [['metrics', 'events', 'abc']],
    [['settings', 'thresholds']],
    [['notifications', 'reminder']],
  ])('reenvía %j a la API con la sesión', async (path) => {
    const response = await call(GET, path);

    expect(response.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledWith(
      `http://api.test/${path.join('/')}`,
      expect.objectContaining({ headers: expect.objectContaining({ Authorization: 'Bearer token' }) }),
    );
  });

  it.each([
    [['auth', 'refresh']],
    [['auth', 'login']],
    [['AUTH', 'refresh']],
    [['metrics', '..', 'auth', 'refresh']],
    [['metrics', '.', 'x']],
    [['']],
  ])('rechaza %j sin llamar a la API', async (path) => {
    const response = await call(POST, path, 'POST');

    expect(response.status).toBe(404);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
