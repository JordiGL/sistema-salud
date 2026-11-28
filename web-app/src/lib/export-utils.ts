import { Metric } from "@/types/metrics";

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

const formatDataForExport = (data: Metric[], t: Translate, locale?: string): Record<string, string>[] => {
  return data.map((row) => ({
    [t("Export.date")]:
      new Date(row.createdAt).toLocaleDateString(locale) +
      " " +
      new Date(row.createdAt).toLocaleTimeString(locale),
    [t("Export.context")]: row.measurementContext
      ? t(`ContextOptions.${row.measurementContext}`)
      : "-",
    [t("Export.bp")]: row.bloodPressure || "-",
    [t("Export.pulse")]: row.pulse ? row.pulse.toString() : "-",
    [t("Export.spo2")]: row.spo2 ? row.spo2.toString() : "-",
    [t("Export.weight")]: row.weight ? row.weight.toString() : "-",
    [t("Export.location")]: row.weightLocation
      ? t(`LocationOptions.${row.weightLocation}`)
      : "-",
    [t("Export.ca125")]: row.ca125 ? row.ca125.toString() : "-",
    [t("Export.notes")]: row.notes
      ? row.notes.replace(/(\r\n|\n|\r)/gm, " ")
      : "-",
  }));
};

export const buildCSV = (data: Metric[], t: Translate, locale?: string): string | null => {
  const rows = formatDataForExport(data, t, locale);
  if (rows.length === 0) return null;

  const headers = Object.keys(rows[0]);
  return [
    headers.map(escapeCSV).join(","),
    ...rows.map((row) => headers.map((field) => escapeCSV(row[field])).join(",")),
  ].join("\r\n");
};

export const buildXML = (data: Metric[], t: Translate, locale?: string): string | null => {
  const rows = formatDataForExport(data, t, locale);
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
export const downloadCSV = (data: Metric[], filename: string, t: Translate, locale?: string) => {
  const csv = buildCSV(data, t, locale);
  if (csv) downloadFile(csv, filename, "csv", "text/csv");
};

export const downloadXML = (data: Metric[], filename: string, t: Translate, locale?: string) => {
  const xml = buildXML(data, t, locale);
  if (xml) downloadFile(xml, filename, "xml", "text/xml");
};
