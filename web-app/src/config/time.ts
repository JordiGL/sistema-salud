/**
 * Zona horaria con la que se muestran todas las fechas. Fija para que el servidor
 * (Vercel, en UTC) y el navegador pinten la misma hora (si no, React da error #418 y
 * durante un instante se ven las horas en UTC).
 */
export const APP_TIME_ZONE = 'Europe/Madrid';
