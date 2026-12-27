"use client";

import { useTranslations } from "next-intl";
import { isExtraMeasure } from "@/lib/extra-measures";
import { isCustomKey } from "@/lib/custom-measures";
import { useCustomMeasures } from "@/components/custom-measures-provider";
import { isMeasure, type ProfileMeasure } from "@/lib/measures";

/** Nombre de una medida (las de siempre y las de serie nuevas), en el idioma de la pantalla. */
export function useMeasureName() {
  const family = useTranslations("Family.measureNames");
  const extra = useTranslations("ExtraMeasures");
  const { custom } = useCustomMeasures();
  return (measure: ProfileMeasure): string => {
    if (isCustomKey(measure)) return custom.find((m) => m.key === measure)?.name ?? '';
    return isExtraMeasure(measure) ? extra(measure) : family(measure);
  };
}

/** Igual, con el nombre corto del menú: «Tensión», «Oxígeno». */
export function useShortMeasureName() {
  const tabs = useTranslations("Tabs");
  const name = useMeasureName();
  return (measure: ProfileMeasure): string =>
    isMeasure(measure) ? tabs(measure === "bloodPressure" ? "bp" : measure) : name(measure);
}
