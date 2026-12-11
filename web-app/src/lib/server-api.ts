import 'server-only';
import { redirect } from 'next/navigation';
import { cookies } from 'next/headers';
import { chooseProfile, PROFILE_COOKIE } from './profile-choice';
import { API_URL, getSessionToken, getSessionUserId } from './session';
import { MEASURES, type Measure } from '@/lib/measures';
import { DEFAULT_THRESHOLDS, type ThresholdConfig } from '@/types/thresholds';
import type { HealthEvent, Metric } from '@/types/metrics';
import type { Profile } from '@/types/profile';
import type { Me } from './api';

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
  // Ha entrado con una contraseña temporal: primero tiene que cambiarla.
  if (response.status === 403) {
    const body = await response.json().catch(() => ({}));
    if (body.message === 'PASSWORD_CHANGE_REQUIRED') redirect(`/${locale}/cambiar-contrasena`);
    throw new Error(`API ${path}: 403`);
  }
  if (!response.ok) throw new Error(`API ${path}: ${response.status}`);
  return response.json() as Promise<T>;
}

/** Ruta de la API dentro de un perfil. */
export const profilePath = (profileId: string, path: string) =>
  `/profiles/${encodeURIComponent(profileId)}${path}`;

/**
 * Cuenta, perfil que se muestra y sus datos. El perfil es el pedido en la dirección, o el
 * último usado, o el primero (ver chooseProfile); profile null si la cuenta no tiene ninguno.
 */
export async function loadProfileData(locale: string, requested?: string) {
  const [profiles, userId, me] = await Promise.all([
    fetchWithSession<Profile[]>('/profiles', locale),
    getSessionUserId(),
    fetchWithSession<Me>('/me', locale),
  ]);
  const { modules } = me;
  const remembered = (await cookies()).get(PROFILE_COOKIE)?.value;
  const profile = chooseProfile(profiles, requested, remembered);
  if (!profile) return { userId, modules, profiles, profile: null };

  // Todos los registros: el estado del peso depende también de los anteriores.
  const [metrics, events, thresholds, measures] = await Promise.all([
    fetchWithSession<Metric[]>(profilePath(profile.id, '/metrics'), locale),
    fetchWithSession<HealthEvent[]>(profilePath(profile.id, '/metrics/events'), locale),
    fetchWithSession<ThresholdConfig>(profilePath(profile.id, '/settings/thresholds'), locale).catch(
      (error: unknown) => {
        // La redirección al login no se debe tragar; otros errores usan los umbrales por defecto.
        if (error instanceof Error && error.message.startsWith('API ')) return DEFAULT_THRESHOLDS;
        throw error;
      },
    ),
    fetchWithSession<Measure[]>(profilePath(profile.id, '/settings/measures'), locale).catch((error: unknown) => {
      if (error instanceof Error && error.message.startsWith('API ')) return [...MEASURES];
      throw error;
    }),
  ]);
  return { userId, modules, profiles, profile, metrics, events, thresholds, measures };
}
