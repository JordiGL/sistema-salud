export const STORAGE_KEYS = {
  TOKEN: "health_token",
};

export const API_ROUTES = {
  BASE: process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000",
  METRICS: "/metrics",
  AUTH_LOGIN: "/auth/login",
};

export const METRICS_LIMIT = 90;

export const APP_ROUTES = {
  LOGIN: "/login",
  DASHBOARD: "/",
};
