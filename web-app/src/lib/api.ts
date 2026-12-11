import { API_ROUTES } from "./constants";
import type { Profile } from "@/types/profile";
import { Metric, MetricsFilters, HealthEvent } from "@/types/metrics";
import type { ThresholdConfig } from "@/types/thresholds";

/** Datos de un registro tal y como salen del formulario (texto, número o vacío). */
export type MetricInput = {
  [K in "bloodPressure" | "measurementContext" | "weightLocation" | "notes" | "pulse" | "spo2" | "weight" | "ca125"]?:
    string | number | null;
} & { createdAt?: string; clientId?: string };

/** Datos de un evento para crearlo o editarlo. */
export type EventInput = Partial<Pick<HealthEvent, "type" | "date" | "notes">> & { clientId?: string };

// --- ERRORES ---
export class ApiError extends Error {
  constructor(
    public message: string,
    public status: number,
    public data?: unknown
  ) {
    super(message);
    this.name = "ApiError";
  }
}

// --- CUENTA Y PERFIL ACTUALES ---
// Los datos de salud y su configuración son de un perfil: las rutas van bajo /profiles/:id.
// Los fija el Dashboard con lo que carga el servidor.
let currentProfileId: string | null = null;
let currentUserId: string | null = null;

export function setCurrentProfile(profileId: string | null, userId: string | null) {
  currentProfileId = profileId;
  currentUserId = userId;
}

/** Cuenta con la sesión abierta y perfil que se está viendo (null si aún no se conocen). */
export function getCurrentContext() {
  return { userId: currentUserId, profileId: currentProfileId };
}

/** Ruta de la API dentro de un perfil (por defecto, el actual). */
function profilePath(path: string, profileId = currentProfileId): string {
  if (!profileId) throw new ApiError("NO_PROFILE", 0);
  return `/profiles/${encodeURIComponent(profileId)}${path}`;
}

// --- CLIENTE HTTP ---
async function httpClient<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const { headers, ...customConfig } = options;

  const config: RequestInit = {
    ...customConfig,
    headers: { "Content-Type": "application/json", ...headers },
  };

  // Este cliente es el del navegador: pasa por el intermediario de la web (/api/backend),
  // que añade el token de la cookie httpOnly. El servidor usa fetchWithSession.
  const url = `${API_ROUTES.PROXY}${endpoint}`;

  try {
    const response = await fetch(url, config);

    if (response.status === 401) {
      if (typeof window !== "undefined") {
        window.dispatchEvent(new Event("auth:logout"));
      }
      throw new ApiError("UNAUTHORIZED", 401);
    }

    if (!response.ok) {
      const errorBody = await response.json().catch(() => ({}));
      const message =
        errorBody.message || errorBody.error || `Error ${response.status}`;
      throw new ApiError(message, response.status, errorBody);
    }

    if (response.status === 204) return null as unknown as T;
    return await response.json();
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(
      error instanceof Error ? error.message : "Network error",
      0
    );
  }
}

// Convierte cadenas vacías y NaN en null antes de enviar a la API.
function preparePayload(data: MetricInput): Record<string, string | number | null> {
  const clean: Record<string, string | number | null> = {};

  const cleanNumber = (val: unknown) => {
    if (val === '' || val === null || val === undefined) return null;
    const num = Number(val);
    return isNaN(num) ? null : num;
  };

  const cleanString = (val: unknown) => {
    if (!val || typeof val !== 'string') return null;
    return val.trim() === '' ? null : val.trim();
  };

  // Siempre enviamos todos los campos para que, en caso de estar vacíos/undefined, 
  // se envíen como null y el cursor de la BDD se actualice borrando el valor anterior.
  clean.bloodPressure = cleanString(data.bloodPressure);
  clean.measurementContext = cleanString(data.measurementContext);
  clean.weightLocation = cleanString(data.weightLocation);
  clean.notes = cleanString(data.notes);

  if (data.createdAt !== undefined) {
    clean.createdAt = cleanString(data.createdAt);
  }

  // Solo al crear (ver lib/client-id.ts).
  if (data.clientId) clean.clientId = data.clientId;

  clean.pulse = cleanNumber(data.pulse);
  clean.spo2 = cleanNumber(data.spo2);
  clean.weight = cleanNumber(data.weight);
  clean.ca125 = cleanNumber(data.ca125);

  return clean;
}

// --- MÉTODOS PÚBLICOS ---

export const metricApi = {
  getAll: async (filters?: MetricsFilters) => {
    const params = new URLSearchParams();
    if (filters?.range) params.append("range", filters.range);
    if (filters?.context && filters.context !== "all")
      params.append("context", filters.context);
    if (filters?.location && filters.location !== "all")
      params.append("location", filters.location);

    const data = await httpClient<Metric[]>(
      `${profilePath("/metrics")}?${params.toString()}`,
      { cache: "no-store" }
    );

    return data;
  },

  /** Sin profileId, en el perfil actual. */
  create: (data: MetricInput, profileId?: string) =>
    httpClient<Metric>(profilePath("/metrics", profileId), {
      method: "POST",
      body: JSON.stringify(preparePayload(data)),
    }),

  update: (id: string, data: MetricInput) =>
    httpClient<Metric>(profilePath(`/metrics/${id}`), {
      method: "PATCH",
      body: JSON.stringify(preparePayload(data)),
    }),

  delete: (id: string) =>
    httpClient<void>(profilePath(`/metrics/${id}`), { method: "DELETE" }),

  // --- HEALTH EVENTS ---

  getEvents: async (filters?: MetricsFilters) => {
    const params = new URLSearchParams();
    if (filters?.range) params.append("range", filters.range);

    return await httpClient<HealthEvent[]>(
      `${profilePath("/metrics/events")}?${params.toString()}`,
      { cache: "no-store" }
    );
  },

  createEvent: (data: EventInput, profileId?: string) =>
    httpClient<HealthEvent>(profilePath("/metrics/events", profileId), {
      method: "POST",
      body: JSON.stringify(data),
    }),

  deleteEvent: (id: string) =>
    httpClient<void>(profilePath(`/metrics/events/${id}`), { method: "DELETE" }),

  updateEvent: (id: string, data: EventInput) =>
    httpClient<HealthEvent>(profilePath(`/metrics/events/${id}`), {
      method: "PATCH",
      body: JSON.stringify(data),
    }),
};


// Login y logout los gestiona la propia web (rutas /api/auth/*), que guarda el token en una cookie httpOnly.
async function authRequest(path: string, body?: unknown) {
  const response = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new ApiError(error.message || "Error", response.status, error);
  }
}

export const authApi = {
  login: (credentials: { username: string; password: string }) =>
    authRequest(API_ROUTES.AUTH_LOGIN, credentials),
  logout: () => authRequest(API_ROUTES.AUTH_LOGOUT),
};

export const notificationsApi = {
  getPublicKey: () => httpClient<{ publicKey: string }>("/notifications/public-key", { cache: "no-store" }),
  subscribe: (subscription: PushSubscriptionJSON, minLevel: "danger" | "warning", locale: string) =>
    httpClient<null>("/notifications/subscriptions", {
      method: "POST",
      body: JSON.stringify({ subscription, minLevel, locale }),
    }),
  unsubscribe: (endpoint: string) =>
    httpClient<null>("/notifications/subscriptions", {
      method: "DELETE",
      body: JSON.stringify({ endpoint }),
    }),
  sendTest: (endpoint: string) =>
    httpClient<null>("/notifications/test", {
      method: "POST",
      body: JSON.stringify({ endpoint }),
    }),
};

export interface ReminderConfig {
  enabled: boolean;
  everyDays: number;
  hour: number;
  minute: number;
}

export const reminderApi = {
  get: () => httpClient<ReminderConfig>(profilePath("/reminder"), { cache: "no-store" }),
  update: (config: ReminderConfig) =>
    httpClient<ReminderConfig>(profilePath("/reminder"), {
      method: "PUT",
      body: JSON.stringify(config),
    }),
  sendTest: () => httpClient<{ devices: number }>(profilePath("/reminder/test"), { method: "POST" }),
};

export const thresholdsApi = {
  get: () => httpClient<ThresholdConfig>(profilePath("/settings/thresholds"), { cache: "no-store" }),
  getUpdatedAt: () =>
    httpClient<{ updatedAt: string | null }>(profilePath("/settings/thresholds/updated-at"), {
      cache: "no-store",
    }),
  update: (config: ThresholdConfig) =>
    httpClient<ThresholdConfig>(profilePath("/settings/thresholds"), {
      method: "PUT",
      body: JSON.stringify(config),
    }),
};

/** Perfiles a los que tiene acceso la cuenta. */
export const profilesApi = {
  list: () => httpClient<Profile[]>("/profiles", { cache: "no-store" }),
};
