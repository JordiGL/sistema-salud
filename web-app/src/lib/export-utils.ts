import { hasOrigin, measuredKeys, sourcesOf } from '@/lib/source';
import { isMeasure, type ProfileMeasure } from '@/lib/measures';
import type { HealthEvent, Metric } from "@/types/metrics";
import type { ThresholdConfig } from "@/types/thresholds";
import { APP_TIME_ZONE } from "@/config/time";
import { EXTRA_KEYS, EXTRA_MEASURES, type ExtraMeasure } from "./extra-measures";
import type { CustomKey, CustomMeasure } from "./custom-measures";

/** Lo que se puede exportar: mediciones y eventos (en el historial van juntos). */
export type ExportItem = Metric | HealthEvent;

const isEvent = (item: ExportItem): item is HealthEvent => "type" in item && item.type !== undefined;
const itemDate = (item: ExportItem) => (isEvent(item) ? item.date || item.createdAt : item.createdAt);

/** Función de traducción (la de next-intl encaja con esta firma). */
export type Translate = (key: string) => string;


const escapeCSV = (value: string | number | null | undefined): string => {
  if (value === null || value === undefined) return "";
  const stringValue = String(value);
  if (/[",\n\r]/.test(stringValue)) {
    return `"${stringValue.replace(/"/g, '""')}"`;
  }
  return stringValue;
};

const escapeXML = (value: string | number | null | undefined): string => {
  if (value === null || value === undefined) return "";
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
};

const sanitizeXMLTag = (key: string): string => {
  // Quita los acentos (Tensión → Tension, Oxígeno → Oxigeno, ç → c)
  const plain = key.normalize("NFD").replace(/[̀-ͯ]/g, "");
  // Reemplazar espacios y caracteres inválidos por guiones bajos
  // Las etiquetas XML deben comenzar con letra o guion bajo
  let safe = plain.replace(/[^a-zA-Z0-9_\-\.]/g, "_");
  if (/^[^a-zA-Z_]/.test(safe)) {
    safe = "_" + safe;
  }
  return safe;
};

const formatDataForExport = (data: ExportItem[], t: Translate, locale?: string, custom: readonly CustomMeasure[] = []): Record<string, string>[] => {
  // Más reciente primero, mediciones y eventos mezclados por fecha.
  const sorted = [...data].sort((a, b) => new Date(itemDate(b)).getTime() - new Date(itemDate(a)).getTime());
  const hasEvents = sorted.some(isEvent);
  const withOrigin = (row: ExportItem) => !isEvent(row) && hasOrigin(row);
  const showOrigin = sorted.some(withOrigin);
  // Una columna por cada medida de serie nueva que tenga algún dato.
  // Y una por cada medida propia con datos.
  const extraColumns = [...EXTRA_KEYS, ...custom.map((m) => m.key)].filter((key) => sorted.some((row) => !isEvent(row) && row.values?.[key] != null));
  const extraName = (key: ExtraMeasure | CustomKey) => {
    const own = custom.find((m) => m.key === key);
    return own ? `${own.name}${own.unit ? ` (${own.unit})` : ''}` : `${t(`ExtraMeasures.${key}`)} (${EXTRA_MEASURES[key as ExtraMeasure].unit})`;
  };
  const measureName = (key: ProfileMeasure) => (isMeasure(key) ? t(`Export.${key === "bloodPressure" ? "bp" : key}`) : extraName(key));
  /** «Bluetooth · Omron M7»; si no todo lo midió el mismo, con lo de cada uno: «Oxi (Oxígeno)». */
  const origin = (row: Metric) => {
    const kind = t(`Export.sources.${row.source}`);
    const sources = Object.entries(sourcesOf(row)) as [ProfileMeasure, string][];
    const names = [...new Set(sources.map(([, name]) => name))];
    if (names.length <= 1 && (!sources.length || sources.length === measuredKeys(row).length)) {
      return [kind, row.sourceName].filter(Boolean).join(" · ");
    }
    const each = names.map((name) => `${name} (${sources.filter(([, n]) => n === name).map(([key]) => measureName(key)).join(", ")})`.trim());
    return `${kind} · ${each.join("; ")}`;
  };
  const clean = (notes?: string | null) => (notes ? notes.replace(/(\r\n|\n|\r)/gm, " ") : "-");

  return sorted.map((row) => {
    const date = new Date(itemDate(row));
    const base: Record<string, string> = {
      [t("Export.date")]: date.toLocaleDateString(locale, { timeZone: APP_TIME_ZONE }) + " " + date.toLocaleTimeString(locale, { timeZone: APP_TIME_ZONE }),
    };
    // La columna de evento solo aparece si hay alguno.
    if (hasEvents) base[t("Export.event")] = isEvent(row) ? t(`HealthEvents.types.${row.type}`) : "-";
    // Y la de origen, solo si hay algo que no se haya escrito a mano.
    if (showOrigin) {
      base[t("Export.source")] = isEvent(row)
        ? "-"
        : withOrigin(row)
          ? origin(row as Metric)
          : t("Export.sources.manual");
    }

    if (isEvent(row)) {
      return {
        ...base,
        [t("Export.bp")]: "-",
        [t("Export.pulse")]: "-",
        [t("Export.spo2")]: "-",
        [t("Export.ca125")]: "-",
        [t("Export.context")]: "-",
        [t("Export.weight")]: "-",
        [t("Export.location")]: "-",
        ...Object.fromEntries(extraColumns.map((key) => [extraName(key), "-"])),
        [t("Export.notes")]: clean(row.notes),
      };
    }
    return {
      ...base,
      [t("Export.bp")]: row.bloodPressure || "-",
      [t("Export.pulse")]: row.pulse ? row.pulse.toString() : "-",
      [t("Export.spo2")]: row.spo2 ? row.spo2.toString() : "-",
      [t("Export.ca125")]: row.ca125 ? row.ca125.toString() : "-",
      [t("Export.context")]: row.measurementContext ? t(`ContextOptions.${row.measurementContext}`) : "-",
      [t("Export.weight")]: row.weight ? row.weight.toString() : "-",
      [t("Export.location")]: row.weightLocation ? t(`LocationOptions.${row.weightLocation}`) : "-",
      ...Object.fromEntries(extraColumns.map((key) => [extraName(key), row.values?.[key]?.toString() ?? "-"])),
      [t("Export.notes")]: clean(row.notes),
    };
  });
};

export const buildCSV = (data: ExportItem[], t: Translate, locale?: string, custom: readonly CustomMeasure[] = []): string | null => {
  const rows = formatDataForExport(data, t, locale, custom);
  if (rows.length === 0) return null;

  const headers = Object.keys(rows[0]);
  return [
    headers.map(escapeCSV).join(","),
    ...rows.map((row) => headers.map((field) => escapeCSV(row[field])).join(",")),
  ].join("\r\n");
};

export const buildXML = (data: ExportItem[], t: Translate, locale?: string, custom: readonly CustomMeasure[] = []): string | null => {
  const rows = formatDataForExport(data, t, locale, custom);
  if (rows.length === 0) return null;

  let xml = '<?xml version="1.0" encoding="UTF-8"?>\n<registros>\n';
  rows.forEach((row) => {
    xml += "  <registro>\n";
    Object.entries(row).forEach(([key, value]) => {
      const tag = sanitizeXMLTag(key);
      xml += `    <${tag}>${escapeXML(value)}</${tag}>\n`;
    });
    xml += "  </registro>\n";
  });
  return xml + "</registros>";
};

const downloadFile = (content: string, filename: string, extension: string, mimeType: string) => {
  const blob = new Blob([content], { type: `${mimeType};charset=utf-8;` });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${filename}_${new Date().toISOString().split("T")[0]}.${extension}`;
  link.style.visibility = "hidden";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};

/** `locale`: idioma de la app, para el formato de la fecha. */
export const downloadCSV = (data: ExportItem[], filename: string, t: Translate, locale?: string, custom: readonly CustomMeasure[] = []) => {
  const csv = buildCSV(data, t, locale, custom);
  if (csv) downloadFile(csv, filename, "csv", "text/csv");
};

export const downloadXML = (data: ExportItem[], filename: string, t: Translate, locale?: string, custom: readonly CustomMeasure[] = []) => {
  const xml = buildXML(data, t, locale, custom);
  if (xml) downloadFile(xml, filename, "xml", "text/xml");
};

/** Copia de seguridad completa: los datos tal cual vienen de la API, para guardar o restaurar. */
export const buildBackup = (
  data: { metrics: Metric[]; events: HealthEvent[]; thresholds: ThresholdConfig },
  now = new Date(),
): string =>
  JSON.stringify(
    {
      app: "vital.ai",
      version: 1,
      exportedAt: now.toISOString(),
      metrics: data.metrics,
      events: data.events,
      thresholds: data.thresholds,
    },
    null,
    2,
  );

export const downloadBackup = (data: Parameters<typeof buildBackup>[0], filename: string) => {
  downloadFile(buildBackup(data), filename, "json", "application/json");
};
