import 'server-only';
import { redirect } from 'next/navigation';
import { API_URL, getSessionToken } from './session';

/**
 * Llamada a la API desde el servidor con la sesión del usuario.
 * Sin sesión (o si la API la rechaza) se va al login: los datos de salud no son públicos.
 */
export async function fetchWithSession<T>(path: string, locale: string): Promise<T> {
  const token = await getSessionToken();
  if (!token) redirect(`/${locale}/login`);

  const response = await fetch(`${API_URL}${path}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  });
  // Hay cookie pero la API no la acepta: hay que borrarla antes de ir al login.
  if (response.status === 401) redirect(`/api/auth/expired?locale=${locale}`);
  if (!response.ok) throw new Error(`API ${path}: ${response.status}`);
  return response.json() as Promise<T>;
}
