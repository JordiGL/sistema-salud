"use client";

import { useOptions } from "@/components/options-provider";
import type { SelectOption } from "@/lib/options";

/** Opciones de contexto y lugar (de serie y propias), con sus textos ya traducidos. */
export function useMetricManager() {
  const options = useOptions();
  const toSelect = (kind: "context" | "location", keep?: string | null): SelectOption[] =>
    options.choices(kind, keep).map((o) => ({ key: o.key, value: o.label }));

  return {
    /** `keep`: la opción archivada que el registro que se edita aún usa. */
    contextOptions: (keep?: string | null) => toSelect("context", keep),
    locationOptions: (keep?: string | null) => toSelect("location", keep),
    /** El texto de una opción ya viene traducido en `value`. */
    translateOption: (_category: string, option: SelectOption) => option.value,
    renderContext: (key: string) => options.label("context", key),
    renderLocation: (key: string) => options.label("location", key),
  };
}
