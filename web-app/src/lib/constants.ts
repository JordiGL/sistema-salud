export const API_ROUTES = {
  BASE: process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000",
  METRICS: "/metrics",
  /** Intermediario de la web hacia la API (usado desde el navegador). */
  PROXY: "/api/backend",
  AUTH_LOGIN: "/api/auth/login",
  AUTH_LOGOUT: "/api/auth/logout",
};

export const METRICS_LIMIT = 90;

export const APP_ROUTES = {
  LOGIN: "/login",
  DASHBOARD: "/",
};
