/** Estado de un valor. Se calcula con los umbrales configurables (lib/thresholds.ts). */
export type HealthStatus = "normal" | "warning" | "danger";

export const STATUS_COLORS = {
  normal: {
    border: "border-l-metric-stable",
    text: "text-foreground",
    icon: "text-muted-foreground",
  },
  warning: {
    border: "border-l-metric-warning",
    text: "text-metric-warning",
    icon: "text-metric-warning",
  },
  danger: {
    border: "border-l-metric-alert",
    text: "text-metric-alert",
    icon: "text-metric-alert",
  },
};
