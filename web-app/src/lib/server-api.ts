import 'server-only';
import { redirect } from 'next/navigation';
import { cookies } from 'next/headers';
import { chooseProfile, PROFILE_COOKIE } from './profile-choice';
import { API_URL, getSessionToken, getSessionUserId } from './session';
import { MEASURES, type ProfileMeasure } from '@/lib/measures';
import { DEVICE_HISTORY_DAYS } from '@/lib/constants';
import { DEFAULT_THRESHOLDS, type ThresholdConfig } from '@/types/thresholds';
import type { HealthEvent, Metric } from '@/types/metrics';
import type { Profile } from '@/types/profile';
import type { CustomMeasure } from '@/lib/custom-measures';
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

/** Registros, eventos, umbrales y medidas de un perfil. */
async function loadProfileContent(profileId: string, locale: string, allHistory: boolean) {
  // Todo lo apuntado, desde siempre (el estado del peso depende de los anteriores). De las
  // mediciones de pulso de una base, salvo que se pida todo, solo las recientes.
  const window = allHistory ? '' : `?deviceDays=${DEVICE_HISTORY_DAYS}`;
  const [metrics, events, thresholds, measures, older, customMeasures] = await Promise.all([
    fetchWithSession<Metric[]>(profilePath(profileId, `/metrics${window}`), locale),
    fetchWithSession<HealthEvent[]>(profilePath(profileId, '/metrics/events'), locale),
    fetchWithSession<ThresholdConfig>(profilePath(profileId, '/settings/thresholds'), locale).catch(
      (error: unknown) => {
        // La redirección al login no se debe tragar; otros errores usan los umbrales por defecto.
        if (error instanceof Error && error.message.startsWith('API ')) return DEFAULT_THRESHOLDS;
        throw error;
      },
    ),
    fetchWithSession<ProfileMeasure[]>(profilePath(profileId, '/settings/measures'), locale).catch((error: unknown) => {
      if (error instanceof Error && error.message.startsWith('API ')) return [...MEASURES] as ProfileMeasure[];
      throw error;
    }),
    allHistory
      ? { count: 0 }
      : fetchWithSession<{ count: number }>(profilePath(profileId, `/metrics/older?deviceDays=${DEVICE_HISTORY_DAYS}`), locale).catch(
          (error: unknown) => {
            if (error instanceof Error && error.message.startsWith('API ')) return { count: 0 };
            throw error;
          },
        ),
    // Las medidas propias solo hacen falta para el informe: sin ellas, solo las de serie.
    allHistory
      ? fetchWithSession<CustomMeasure[]>(profilePath(profileId, '/settings/custom-measures'), locale).catch(() => [] as CustomMeasure[])
      : ([] as CustomMeasure[]),
  ]);
  return { metrics, events, thresholds, measures, olderMetrics: older.count, customMeasures };
}

/**
 * Cuenta, perfil que se muestra y sus datos. El perfil es el pedido en la dirección, o el
 * último usado, o el primero (ver chooseProfile); profile null si la cuenta no tiene ninguno.
 */
export async function loadProfileData(locale: string, requested?: string, { allHistory = false } = {}) {
  const account = Promise.all([
    fetchWithSession<Profile[]>('/profiles', locale),
    getSessionUserId(),
    fetchWithSession<Me>('/me', locale),
  ]);
  // Con el perfil en la dirección, sus datos se piden a la vez que la lista: casi siempre es el que
  // se abre, y así no se espera a la lista. Si no lo es (sin acceso), se descartan y se piden los
  // del elegido. La API comprueba el acceso igualmente.
  const early = requested ? loadProfileContent(requested, locale, allHistory) : undefined;
  early?.catch(() => {}); // si se descarta, que su error no quede sin atender
  const [profiles, userId, me] = await account;
  const { modules } = me;
  const remembered = (await cookies()).get(PROFILE_COOKIE)?.value;
  const profile = chooseProfile(profiles, requested, remembered);
  if (!profile) return { userId, modules, profiles, profile: null };

  const content = await (early && profile.id === requested ? early : loadProfileContent(profile.id, locale, allHistory));
  return { userId, modules, profiles, profile, ...content };
}
