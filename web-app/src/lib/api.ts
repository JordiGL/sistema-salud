import type { AlertType, TrendRule } from "@/types/thresholds";
import { API_ROUTES } from "./constants";
import {
  startAuthentication,
  startRegistration,
  type PublicKeyCredentialCreationOptionsJSON,
  type PublicKeyCredentialRequestOptionsJSON,
} from "@simplewebauthn/browser";
import type { Profile, ProfileRole } from "@/types/profile";
import type { AppModule } from "@/components/modules-provider";
import type { ProfileMeasure } from "@/lib/measures";
import { EXTRA_KEYS, type ExtraMeasure } from "@/lib/extra-measures";
import type { CustomMeasure, MeasureGroup } from "@/lib/custom-measures";
import { Metric, MetricsFilters, HealthEvent } from "@/types/metrics";
import type { ThresholdConfig } from "@/types/thresholds";
import type { Sources } from "./source";

/** Datos de un registro tal y como salen del formulario (texto, número o vacío). */
export type MetricInput = {
  [K in "bloodPressure" | "measurementContext" | "weightLocation" | "notes" | "pulse" | "spo2" | "weight" | "ca125" | ExtraMeasure]?:
    string | number | null;
} & {
  createdAt?: string; clientId?: string; source?: 'bluetooth'; sourceName?: string;
  /** Qué aparato midió cada valor. */
  sources?: Sources;
  /** Medidas propias: valor por su identificador (sin `custom:`). */
  custom?: Record<string, string | number | null | undefined>;
};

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
function preparePayload(data: MetricInput): Record<string, string | number | Record<string, string | number | null> | null> {
  const clean: Record<string, string | number | Record<string, string | number | null> | null> = {};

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

  // Solo si lo ha medido un aparato; sin esto la API lo guarda como escrito a mano.
  if (data.source) {
    clean.source = data.source;
    clean.sourceName = cleanString(data.sourceName);
    if (data.sources) clean.sources = data.sources as Record<string, string>;
  }

  clean.pulse = cleanNumber(data.pulse);
  clean.spo2 = cleanNumber(data.spo2);
  clean.weight = cleanNumber(data.weight);
  clean.ca125 = cleanNumber(data.ca125);

  // Las medidas nuevas van juntas en `values`. Al crear (con clientId) solo las que tienen
  // valor; al editar, una vacía va como null y se borra.
  const creating = Boolean(data.clientId);
  const values: Record<string, number | null> = {};
  for (const key of EXTRA_KEYS) {
    const value = cleanNumber(data[key]);
    if (value !== null || !creating) values[key] = value;
  }
  for (const [id, raw] of Object.entries(data.custom ?? {})) {
    const value = cleanNumber(raw);
    if (value !== null || !creating) values[`custom:${id}`] = value;
  }
  if (Object.keys(values).length) clean.values = values;

  return clean;
}

// --- MÉTODOS PÚBLICOS ---

export const metricApi = {
  /** Sin profileId, en el perfil actual. */
  getAll: async (filters?: MetricsFilters, profileId?: string) => {
    const params = new URLSearchParams();
    if (filters?.deviceDays) params.append("deviceDays", String(filters.deviceDays));
    if (filters?.range) params.append("range", filters.range);
    if (filters?.context && filters.context !== "all")
      params.append("context", filters.context);
    if (filters?.location && filters.location !== "all")
      params.append("location", filters.location);

    const data = await httpClient<Metric[]>(
      `${profilePath("/metrics", profileId)}?${params.toString()}`,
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

  getEvents: async (filters?: MetricsFilters, profileId?: string) => {
    const params = new URLSearchParams();
    if (filters?.range) params.append("range", filters.range);

    return await httpClient<HealthEvent[]>(
      `${profilePath("/metrics/events", profileId)}?${params.toString()}`,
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


/** Un resultado de un análisis: de una medida que ya existe, o de una que se crea al guardarlo. */
export type LabResultInput = { value: number } & ({ key: ProfileMeasure } | { measure: NewCustomMeasure });

export const labResultsApi = {
  /** Guarda un análisis ya repasado: medidas nuevas, registro y evento, o todo o nada. */
  save: (profileId: string, data: { takenAt: string; results: LabResultInput[]; event: boolean; clientId?: string }) =>
    httpClient<{ metric: Metric; event: HealthEvent | null; customMeasures: CustomMeasure[] }>(profilePath("/lab-results", profileId), {
      method: "POST",
      body: JSON.stringify(data),
    }),
};

/** Dispositivo con huella de la propia cuenta. */
export interface Passkey {
  id: string;
  deviceName: string;
  createdAt: string;
  lastUsedAt: string | null;
}

export const passkeysApi = {
  list: () => httpClient<Passkey[]>("/auth/passkeys", { cache: "no-store" }),
  /** Pide la huella y la registra; devuelve el identificador y la lista actualizada. */
  register: async (password: string, deviceName: string) => {
    const { options, challengeToken } = await httpClient<{
      options: PublicKeyCredentialCreationOptionsJSON;
      challengeToken: string;
    }>("/auth/passkeys/register/options", { method: "POST", body: JSON.stringify({ password }) });
    const response = await startRegistration({ optionsJSON: options });
    const passkeys = await httpClient<Passkey[]>("/auth/passkeys/register", {
      method: "POST",
      body: JSON.stringify({ challengeToken, response, deviceName }),
    });
    return { id: response.id, passkeys };
  },
  remove: (id: string) => httpClient<null>(`/auth/passkeys/${encodeURIComponent(id)}`, { method: "DELETE" }),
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
  return response.json().catch(() => null);
}

export const authApi = {
  login: (credentials: { username: string; password: string }) =>
    authRequest(API_ROUTES.AUTH_LOGIN, credentials),
  /** Entra con la huella, sin escribir el correo. */
  loginWithPasskey: async () => {
    const { options, challengeToken } = (await authRequest("/api/auth/passkey/options")) as {
      options: PublicKeyCredentialRequestOptionsJSON;
      challengeToken: string;
    };
    const response = await startAuthentication({ optionsJSON: options });
    try {
      const { userId } = (await authRequest("/api/auth/passkey", { challengeToken, response })) as { userId: string };
      return { id: response.id, userId };
    } catch (error) {
      // Se dice cuál se ha rechazado, para dejar de ofrecerla.
      if (error instanceof ApiError) throw new ApiError(error.message, error.status, { passkeyId: response.id });
      throw error;
    }
  },
  logout: () => authRequest(API_ROUTES.AUTH_LOGOUT),
  /** Cierra la sesión solo aquí; en los demás dispositivos sigue abierta. */
  logoutDevice: () => authRequest(API_ROUTES.AUTH_LOGOUT, { scope: "device" }),
  /** Cierra las demás sesiones de la cuenta; esta sigue abierta. */
  changePassword: (currentPassword: string, newPassword: string) =>
    authRequest("/api/auth/password", { currentPassword, newPassword }),
};

/** La propia cuenta (sin datos de salud). */
export interface Me {
  id: string;
  email: string;
  name: string | null;
  isAdmin: boolean;
  mustChangePassword: boolean;
  /** Módulos activos de la cuenta. */
  modules: AppModule[];
}

export const meApi = {
  get: () => httpClient<Me>("/me", { cache: "no-store" }),
};

/** Cuenta tal y como la ve el administrador. */
export interface Account {
  id: string;
  email: string;
  name: string | null;
  isAdmin: boolean;
  disabled: boolean;
  mustChangePassword: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  modules: AppModule[];
  /** Perfiles de los que es la única propietaria activa (solo el número). */
  soleOwnerProfiles: number;
  /** Dispositivos con huella. */
  passkeys: number;
}

/** Última copia de seguridad; `late` si hace demasiado o no hay ninguna apuntada. */
export interface BackupStatus {
  lastAt: string | null;
  late: boolean;
}

export const adminApi = {
  backup: () => httpClient<BackupStatus>("/admin/backup", { cache: "no-store" }),
  list: () => httpClient<Account[]>("/admin/users", { cache: "no-store" }),
  create: (email: string, name: string) =>
    httpClient<{ account: Account; temporaryPassword: string }>("/admin/users", {
      method: "POST",
      body: JSON.stringify({ email, ...(name.trim() ? { name: name.trim() } : {}) }),
    }),
  resetPassword: (id: string) =>
    httpClient<{ temporaryPassword: string }>(`/admin/users/${encodeURIComponent(id)}/reset-password`, {
      method: "POST",
    }),
  setModule: (id: string, module: AppModule, enabled: boolean) =>
    httpClient<Account>(`/admin/users/${encodeURIComponent(id)}/modules/${module}`, {
      method: "PUT",
      body: JSON.stringify({ enabled }),
    }),
  update: (id: string, changes: { disabled?: boolean; isAdmin?: boolean }) =>
    httpClient<Account>(`/admin/users/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(changes),
    }),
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

/** Base en casa del perfil (MEJORAS-11). */
export interface Device {
  id: string;
  name: string;
  createdAt: string;
  lastSeenAt: string | null;
  lastReadingAt: string | null;
  battery: number | null;
  /** Aparatos que ve la base, según su último aviso. */
  nearby: { at: string; devices: SeenDevice[] } | null;
  /** Cambia cada vez que se enlaza: así se sabe que ya se ha usado el código. Solo para quien puede editarla. */
  linkId?: string;
  /** Contraseña de la red de la base, donde se cambian sus opciones (en una sin actualizar, un código); solo la ven quienes pueden editarla. */
  wifiCode?: string;
  /** Las opciones de la base están abiertas: código de esta petición y hasta cuándo vale. */
  wifiRequest?: WifiRequest | null;
  /** Los añadidos: la base solo lee estos. */
  peripherals: Peripheral[];
  /** Qué versión lleva y cómo salió su última orden; solo lo ven quienes pueden editarla. */
  software?: DeviceSoftware | null;
  /** La orden (actualizar o reiniciar) que la base aún no ha atendido. */
  command?: DeviceCommand | null;
  /** Se actualiza sola de madrugada cuando hay una versión nueva. */
  autoUpdate?: boolean;
}

export type DeviceCommandKind = "update" | "restart";

export interface DeviceCommand {
  kind: DeviceCommandKind;
  at: string;
  expiresAt: string;
}

export interface DeviceSoftware {
  /** Falta en una Raspberry. */
  platform?: "android" | "esp32";
  version: string | null;
  /** La última de GitHub, si no es la que lleva. */
  available: string | null;
  last: { kind: DeviceCommandKind; at: string; ok: boolean; version?: string; message?: string } | null;
  /** La contraseña de su red. Solo la dicen las que también se pueden enlazar desde un móvil. */
  networkPassword?: string;
}

export type PeripheralType = "heart" | "blood_pressure" | "oximeter" | "scale" | "glucose" | "thermometer";

export interface SeenDevice {
  type: PeripheralType;
  address: string;
  name: string;
}

export interface WifiRequest {
  at: string;
}

export interface Peripheral {
  id: string;
  /** null: escrito a mano y la base aún no lo ha visto. */
  type: PeripheralType | null;
  address: string;
  name: string;
  paused: boolean;
  /** Batería (%) si el dispositivo la informa. */
  battery?: number | null;
}

export interface DeviceOptions {
  historyMinutes: number;
  sustainedMinutes: number;
  alertPauseMinutes: number;
  offlineNotify: boolean;
}

const deviceUrl = (path = "") => profilePath(`/devices${path}`);

export const deviceApi = {
  list: () => httpClient<Device[]>(deviceUrl(), { cache: "no-store" }),
  /** Un código de un solo uso para dar de alta una base nueva con la orden de instalación. */
  createPairing: (name: string) =>
    httpClient<{ code: string; expiresAt: string }>(deviceUrl("/pairings"), { method: "POST", body: JSON.stringify({ name }) }),
  /** Un código para volver a enlazar una base que ya existe. */
  relink: (id: string) =>
    httpClient<{ code: string; expiresAt: string }>(deviceUrl(`/${encodeURIComponent(id)}/pairings`), { method: "POST" }),
  rename: (id: string, name: string) =>
    httpClient<null>(deviceUrl(`/${encodeURIComponent(id)}`), { method: "PATCH", body: JSON.stringify({ name }) }),
  revoke: (id: string) => httpClient<null>(deviceUrl(`/${encodeURIComponent(id)}`), { method: "DELETE" }),
  requestWifi: (id: string) => httpClient<WifiRequest>(deviceUrl(`/${encodeURIComponent(id)}/wifi`), { method: "POST" }),
  requestCommand: (id: string, kind: DeviceCommandKind) =>
    httpClient<DeviceCommand>(deviceUrl(`/${encodeURIComponent(id)}/${kind}`), { method: "POST" }),
  setAutoUpdate: (id: string, enabled: boolean) =>
    httpClient<null>(deviceUrl(`/${encodeURIComponent(id)}/auto-update`), { method: "PUT", body: JSON.stringify({ enabled }) }),
  addPeripheral: (id: string, choice: { address: string } | { name: string }) =>
    httpClient<null>(deviceUrl(`/${encodeURIComponent(id)}/peripherals`), { method: "POST", body: JSON.stringify(choice) }),
  removePeripheral: (id: string, peripheralId: string) =>
    httpClient<null>(deviceUrl(`/${encodeURIComponent(id)}/peripherals/${encodeURIComponent(peripheralId)}`), { method: "DELETE" }),
  pausePeripheral: (id: string, peripheralId: string, paused: boolean) =>
    httpClient<null>(deviceUrl(`/${encodeURIComponent(id)}/peripherals/${encodeURIComponent(peripheralId)}/pause`), { method: "PUT", body: JSON.stringify({ paused }) }),
  getOptions: () => httpClient<DeviceOptions>(deviceUrl("/options"), { cache: "no-store" }),
  updateOptions: (options: DeviceOptions) =>
    httpClient<DeviceOptions>(deviceUrl("/options"), { method: "PUT", body: JSON.stringify(options) }),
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

/** Persona con acceso a un perfil. */
export interface ProfileMember {
  userId: string;
  /** Completo solo para el propietario y para uno mismo; null si tiene nombre; si no, con la mitad oculta. */
  email: string | null;
  name: string | null;
  role: ProfileRole;
}

const profileUrl = (profileId: string, path = "") => `/profiles/${encodeURIComponent(profileId)}${path}`;

/** Perfiles a los que tiene acceso la cuenta, y quién tiene acceso a cada uno. */
export const profilesApi = {
  list: () => httpClient<Profile[]>("/profiles", { cache: "no-store" }),
  create: (name: string) =>
    httpClient<{ id: string; name: string }>("/profiles", { method: "POST", body: JSON.stringify({ name }) }),
  rename: (profileId: string, name: string) =>
    httpClient<{ id: string; name: string }>(profileUrl(profileId), { method: "PATCH", body: JSON.stringify({ name }) }),
  members: (profileId: string) =>
    httpClient<ProfileMember[]>(profileUrl(profileId, "/members"), { cache: "no-store" }),
  addMember: (profileId: string, email: string, role: ProfileRole) =>
    httpClient<ProfileMember[]>(profileUrl(profileId, "/members"), {
      method: "POST",
      body: JSON.stringify({ email, role }),
    }),
  changeRole: (profileId: string, userId: string, role: ProfileRole) =>
    httpClient<ProfileMember[]>(profileUrl(profileId, `/members/${encodeURIComponent(userId)}`), {
      method: "PATCH",
      body: JSON.stringify({ role }),
    }),
  /** Avisos de este perfil que recibe la cuenta. */
  setAlerts: (profileId: string, values: { alerts: boolean; reminders: boolean }) =>
    httpClient<{ alerts: boolean; reminders: boolean }>(profileUrl(profileId, "/alerts"), {
      method: "PUT",
      body: JSON.stringify(values),
    }),
  /** Qué se perdería al borrar el perfil (solo el propietario). */
  deletionSummary: (profileId: string) =>
    httpClient<{ metrics: number; events: number; others: string[] }>(profileUrl(profileId, "/deletion"), {
      cache: "no-store",
    }),
  /** Borra el perfil y todos sus datos (solo el propietario). */
  delete: (profileId: string) => httpClient<null>(profileUrl(profileId), { method: "DELETE" }),
  /** Todos los datos del perfil, para guardar una copia antes de borrarlo. */
  exportData: async (profileId: string) => {
    const [metrics, events, thresholds] = await Promise.all([
      httpClient<Metric[]>(`${profilePath("/metrics", profileId)}?range=all`, { cache: "no-store" }),
      httpClient<HealthEvent[]>(`${profilePath("/metrics/events", profileId)}?range=all`, { cache: "no-store" }),
      httpClient<ThresholdConfig>(profilePath("/settings/thresholds", profileId), { cache: "no-store" }),
    ]);
    return { metrics, events, thresholds };
  },
  /** Con el propio id: dejar el perfil. */
  removeMember: (profileId: string, userId: string) =>
    httpClient<null>(profileUrl(profileId, `/members/${encodeURIComponent(userId)}`), { method: "DELETE" }),
};

/** Medidas que lleva un perfil (no tiene por qué ser el abierto). */
export const measuresApi = {
  get: (profileId: string) =>
    httpClient<ProfileMeasure[]>(profileUrl(profileId, "/settings/measures"), { cache: "no-store" }),
  update: (profileId: string, measures: ProfileMeasure[]) =>
    httpClient<ProfileMeasure[]>(profileUrl(profileId, "/settings/measures"), {
      method: "PUT",
      body: JSON.stringify({ measures }),
    }),
};

/** Tipos de evento, contextos y lugares que añade el usuario (MEJORAS-25). */
export type OptionKind = "event" | "context" | "location";
export interface CustomOption { id: string; name: string; color?: string; darkColor?: string; archived: boolean }
/** Las propias de cada lista, y los colores elegidos para los tipos de evento de serie. */
export type CustomOptions = Record<OptionKind, CustomOption[]> & { eventColors: Record<string, { light: string; dark: string }> };

export const optionsApi = {
  get: () => httpClient<CustomOptions>(profilePath("/settings/options"), { cache: "no-store" }),
  add: (kind: OptionKind, data: { name: string; color?: string; darkColor?: string }) =>
    httpClient<CustomOption>(profilePath(`/settings/options/${kind}`), { method: "POST", body: JSON.stringify(data) }),
  update: (kind: OptionKind, id: string, data: { name?: string; color?: string; darkColor?: string; archived?: boolean }) =>
    httpClient<CustomOption>(profilePath(`/settings/options/${kind}/${id}`), { method: "PATCH", body: JSON.stringify(data) }),
  /** Color propio (claro y oscuro) de un tipo de evento de serie. */
  setEventColors: (type: string, colors: { light: string; dark: string }) =>
    httpClient<CustomOptions>(profilePath(`/settings/options/event-colors/${type}`), { method: "PUT", body: JSON.stringify(colors) }),
  resetEventColors: (type: string) =>
    httpClient<CustomOptions>(profilePath(`/settings/options/event-colors/${type}`), { method: "DELETE" }),
};

/** Plantilla de informe: qué medidas marca la ventana «Informe» al elegirla. */
export interface ReportTemplate {
  id: string;
  name: string;
  measures: string[];
}

export const reportTemplatesApi = {
  list: () => httpClient<ReportTemplate[]>(profilePath("/settings/reports"), { cache: "no-store" }),
  add: (data: Omit<ReportTemplate, "id">) =>
    httpClient<ReportTemplate>(profilePath("/settings/reports"), { method: "POST", body: JSON.stringify(data) }),
  update: (id: string, data: Omit<ReportTemplate, "id">) =>
    httpClient<ReportTemplate>(profilePath(`/settings/reports/${id}`), { method: "PUT", body: JSON.stringify(data) }),
  remove: (id: string) => httpClient<void>(profilePath(`/settings/reports/${id}`), { method: "DELETE" }),
};

export const customMeasuresApi = {
  /** Sin profileId, en el perfil actual. */
  list: (profileId?: string) =>
    httpClient<CustomMeasure[]>(profilePath("/settings/custom-measures", profileId), { cache: "no-store" }),
  add: (data: NewCustomMeasure) =>
    httpClient<CustomMeasure>(profilePath("/settings/custom-measures"), { method: "POST", body: JSON.stringify(data) }),
  update: (key: string, data: Partial<Pick<NewCustomMeasure, "name" | "unit" | "warning" | "danger" | "group" | "type" | "trend">> & { archived?: boolean }) =>
    httpClient<CustomMeasure>(profilePath(`/settings/custom-measures/${key}`), { method: "PATCH", body: JSON.stringify(data) }),
};

export interface NewCustomMeasure {
  name: string;
  unit: string;
  decimals: number;
  min: number;
  max: number;
  warning: { min: number | null; max: number | null };
  danger: { min: number | null; max: number | null };
  group: MeasureGroup;
  type?: AlertType | null;
  trend?: TrendRule;
}
