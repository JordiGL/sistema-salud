"use client";

import { useTranslations } from "next-intl";
import { SelectOption, CONTEXT_OPTIONS, LOCATION_OPTIONS } from "@/lib/options";

/** Opciones de contexto y lugar, con sus textos traducidos. */
export function useMetricManager() {
  const t = useTranslations();

  const translateOption = (category: string, option: SelectOption) => {
    const translationKey = `${category}.${option.key}`;
    return t.has(translationKey) ? t(translationKey) : option.value;
  };

  const renderContext = (contextKey: string) => {
    const option = CONTEXT_OPTIONS.find((o) => o.key === contextKey);
    return option ? translateOption("ContextOptions", option) : contextKey;
  };

  const renderLocation = (locationKey: string) => {
    const option = LOCATION_OPTIONS.find((o) => o.key === locationKey);
    return option ? translateOption("LocationOptions", option) : locationKey;
  };

  return {
    contextOptions: CONTEXT_OPTIONS,
    locationOptions: LOCATION_OPTIONS,
    translateOption,
    renderContext,
    renderLocation,
  };
}
