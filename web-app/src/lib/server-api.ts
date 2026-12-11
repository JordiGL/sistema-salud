import 'server-only';
import { redirect } from 'next/navigation';
import { API_URL, getSessionToken, getSessionUserId } from './session';
import { DEFAULT_THRESHOLDS, type ThresholdConfig } from '@/types/thresholds';
import type { HealthEvent, Metric } from '@/types/metrics';
import type { Profile } from '@/types/profile';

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

/** Ruta de la API dentro de un perfil. */
export const profilePath = (profileId: string, path: string) =>
  `/profiles/${encodeURIComponent(profileId)}${path}`;

/**
 * Cuenta, perfil que se muestra y sus datos. Por ahora el primer perfil de la cuenta;
 * profile null si la cuenta todavía no tiene acceso a ninguno.
 */
export async function loadProfileData(locale: string) {
  const [profiles, userId] = await Promise.all([
    fetchWithSession<Profile[]>('/profiles', locale),
    getSessionUserId(),
  ]);
  const profile = profiles[0];
  if (!profile) return { userId, profile: null };

  // Todos los registros: el estado del peso depende también de los anteriores.
  const [metrics, events, thresholds] = await Promise.all([
    fetchWithSession<Metric[]>(profilePath(profile.id, '/metrics'), locale),
    fetchWithSession<HealthEvent[]>(profilePath(profile.id, '/metrics/events'), locale),
    fetchWithSession<ThresholdConfig>(profilePath(profile.id, '/settings/thresholds'), locale).catch(
      (error: unknown) => {
        // La redirección al login no se debe tragar; otros errores usan los umbrales por defecto.
        if (error instanceof Error && error.message.startsWith('API ')) return DEFAULT_THRESHOLDS;
        throw error;
      },
    ),
  ]);
  return { userId, profile, metrics, events, thresholds };
}
