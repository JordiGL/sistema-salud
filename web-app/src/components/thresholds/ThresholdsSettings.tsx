'use client';

import { useEffect, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { ChevronDown, Loader2, RotateCcw, Ruler, Save } from 'lucide-react';
import { ICONS } from '@/components/family/MeasuresDialog';
import type { BuiltInMeasure } from '@/lib/measures';
import { thresholdsApi, customMeasuresApi, ApiError } from '@/lib/api';
import { ALERT_TYPES, DEFAULT_THRESHOLDS, AlertType, RangeMetric, ThresholdConfig, TrendRule } from '@/types/thresholds';
import { useThresholds } from './ThresholdsContext';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Collapse } from '@/components/ui/collapse';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { APP_TIME_ZONE } from '@/config/time';
import { useMeasures } from '@/components/measures-provider';
import { useCustomMeasures } from '@/components/custom-measures-provider';
import type { CustomMeasure } from '@/lib/custom-measures';
import { activeTrend, rangeLevels } from '@/lib/thresholds';
import { EXTRA_KEYS, EXTRA_MEASURES, isExtraMeasure } from '@/lib/extra-measures';

const RANGE_METRICS: { key: RangeMetric; unit: string }[] = [
  { key: 'systolic', unit: 'mmHg' },
  { key: 'diastolic', unit: 'mmHg' },
  { key: 'pulse', unit: 'bpm' },
  { key: 'spo2', unit: '%' },
  { key: 'ca125', unit: 'U/ml' },
  { key: 'weight', unit: 'kg' },
  ...EXTRA_KEYS.map((key) => ({ key, unit: EXTRA_MEASURES[key].unit })),
];

const LEVELS = ['warning', 'danger'] as const;
const SIDES = ['min', 'max'] as const;

type Alerts = Pick<CustomMeasure, 'warning' | 'danger' | 'type' | 'trend'>;

const alertsOf = ({ warning, danger, type, trend }: Alerts): Alerts => ({ type, warning, danger, trend });

/** Una fila de la lista, sea de una medida de serie o propia. */
interface AlertRow {
  key: string;
  name: string;
  unit: string;
  alerts: Alerts;
  set: (next: Alerts) => void;
}

/** Campo numérico compacto; vacío = sin límite (null). */
function NumberInput({ value, onChange, label, suffix }: {
  value: number | null;
  onChange: (value: number | null) => void;
  label: string;
  suffix?: string;
}) {
  return (
    <div className="inline-flex items-center gap-1.5">
      <Input
        type="number"
        inputMode="decimal"
        min={0}
        step="any"
        value={value ?? ''}
        placeholder="—"
        onChange={e => onChange(e.target.value === '' ? null : Number(e.target.value))}
        className="w-20 min-w-0 max-w-full h-9 font-mono bg-background text-center placeholder:text-muted-foreground/40"
        aria-label={label}
      />
      {suffix && <span className="text-xs text-muted-foreground">{suffix}</span>}
    </div>
  );
}

const levelColor = (level: 'warning' | 'danger') => (level === 'danger' ? 'text-metric-alert' : 'text-metric-warning');
const DEFAULT_DAYS = 30;
const NO_LIMITS = { min: null, max: null };
/** Valor de «Sin avisos» en el desplegable; se guarda como `null`. */
const NO_ALERTS = 'none';

/** Un desplegable corto, con el ancho de sus opciones (SELECTORES.md). */
function Choice({ label, value, options, onChange, className }: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
  className: string;
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className={`h-9 max-w-full ${className}`} aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}

/** El recuadro de cada tipo de aviso, dentro de la tarjeta de su medida. */
function AlertBlock({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div role="group" aria-label={title} className="space-y-3 rounded-lg border border-border bg-muted/30 px-3 py-3 sm:px-4">
      <h4 className="text-sm font-semibold">{title}</h4>
      {children}
    </div>
  );
}

/** Los avisos de una medida: primero el tipo y, según él, sus campos. */
function AlertFields({ row }: { row: AlertRow }) {
  const t = useTranslations('Thresholds');
  const { name, alerts, set } = row;
  // Lo que había antes de «Sin avisos»: vuelve si se elige otro tipo antes de salir.
  const before = useRef<Alerts | null>(null);
  const chooseType = (value: string) => {
    if (value === NO_ALERTS) {
      before.current = alerts;
      // Sin límites, además de sin tipo: con ellos seguiría avisando.
      set({ ...alerts, type: null, warning: NO_LIMITS, danger: NO_LIMITS });
      return;
    }
    set({ ...(alerts.type ? alerts : before.current ?? alerts), type: value as AlertType });
  };
  const levels = alerts.type ? rangeLevels(alerts) : null;
  const trend = activeTrend(alerts);
  const setTrend = (change: Partial<TrendRule>) => set({ ...alerts, trend: { ...alerts.trend, ...change } });
  const sideLabel = (side: 'min' | 'max') => (side === 'min' ? t('below') : t('above'));

  return (
    <div className="space-y-4">
      <div className="flex flex-col items-start gap-1.5">
        <span aria-hidden className="text-sm font-semibold">{t('alertType')}</span>
        <Choice
          className="w-48"
          label={`${name} · ${t('alertType')}`}
          value={alerts.type ?? NO_ALERTS}
          options={[...ALERT_TYPES.map((value) => ({ value, label: t(`types.${value}`) })), { value: NO_ALERTS, label: t('noType') }]}
          onChange={chooseType}
        />
      </div>

      {levels && (
        <AlertBlock title={t('types.range')}>
          <div className="grid max-w-64 sm:max-w-80 grid-cols-[3.25rem_minmax(0,1fr)_minmax(0,1fr)] items-center gap-x-2 gap-y-2">
            <span />
            {SIDES.map((side) => (
              <span key={side} className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">{sideLabel(side)}</span>
            ))}
            {LEVELS.map((level) => [
              <span key={`${level}-label`} className={`text-sm font-semibold ${levelColor(level)}`}>{t(level)}</span>,
              ...SIDES.map((side) => (
                <NumberInput
                  key={`${level}-${side}`}
                  label={`${name} · ${t(level)} · ${sideLabel(side)}`}
                  value={levels[level][side]}
                  onChange={(v) => set({ ...alerts, [level]: { ...alerts[level], [side]: v } })}
                />
              )),
            ])}
          </div>
        </AlertBlock>
      )}

      {trend && (
        <AlertBlock title={t('types.trend')}>
          <div className="space-y-2 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <Choice
                className="w-32"
                label={`${name} · ${t('direction')}`}
                value={trend.direction}
                options={[{ value: 'up', label: t('up') }, { value: 'down', label: t('down') }]}
                onChange={(value) => setTrend({ direction: value as TrendRule['direction'] })}
              />
              <span className="text-muted-foreground">{t('reference')}</span>
              <Choice
                className="w-44"
                label={`${name} · ${t('reference')}`}
                value={trend.days === null ? 'previous' : 'days'}
                options={[{ value: 'previous', label: t('previous') }, { value: 'days', label: t('lastDays') }]}
                onChange={(value) => setTrend({ days: value === 'previous' ? null : DEFAULT_DAYS })}
              />
              {trend.days !== null && (
                <NumberInput
                  label={`${name} · ${t('weightPeriod')}`}
                  suffix={t('days')}
                  value={trend.days}
                  onChange={(v) => setTrend({ days: v ?? DEFAULT_DAYS })}
                />
              )}
            </div>
            {LEVELS.map((level) => (
              <div key={level} className="flex items-center gap-2">
                <span className={`w-[3.25rem] shrink-0 font-semibold ${levelColor(level)}`}>{t(level)}</span>
                <span className="whitespace-nowrap text-muted-foreground">{t('moreThan')}</span>
                <NumberInput
                  label={`${name} · ${t(level)} · %`}
                  suffix="%"
                  value={trend[`${level}Pct`]}
                  onChange={(v) => setTrend({ [`${level}Pct`]: v })}
                />
              </div>
            ))}
          </div>
        </AlertBlock>
      )}
    </div>
  );
}

/** Pantalla para configurar los umbrales clínicos (solo con sesión iniciada). */
export function ThresholdsSettings({ onDirtyChange }: {
  /** Avisa si hay cambios sin guardar (para confirmar antes de salir de la pantalla). */
  onDirtyChange?: (dirty: boolean) => void;
} = {}) {
  const t = useTranslations('Thresholds');
  const tCustom = useTranslations('OptionLists.measures');
  const tExtra = useTranslations('ExtraMeasures');
  // Nombre de una medida: las de serie nuevas tienen el suyo propio.
  const metricName = (key: RangeMetric) => (isExtraMeasure(key) ? tExtra(key) : t(`metrics.${key}`));
  const measures = useMeasures();
  // Solo las medidas que lleva el perfil.
  const rangeMetrics = RANGE_METRICS.filter(({ key }) =>
    measures.includes(key === 'systolic' || key === 'diastolic' ? 'bloodPressure' : key),
  );
  const locale = useLocale();
  const { thresholds, setThresholds } = useThresholds();
  const [draft, setDraft] = useState<ThresholdConfig>(() => structuredClone(thresholds));
  const [saving, setSaving] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  // Las medidas propias guardan sus límites en la propia medida: aquí solo lo cambiado sin guardar.
  const { custom, setCustom } = useCustomMeasures();
  const [edits, setEdits] = useState<Record<string, Alerts>>({});
  // Qué medidas están desplegadas.
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const ownMeasures = custom.filter((m) => !m.archived && measures.includes(m.key));
  const edited = ownMeasures.filter((m) => {
    const next = edits[m.key];
    return next !== undefined && JSON.stringify(next) !== JSON.stringify(alertsOf(m));
  });

  // Fecha del último guardado.
  useEffect(() => {
    thresholdsApi.getUpdatedAt().then(r => setUpdatedAt(r.updatedAt)).catch(() => {});
  }, []);

  const builtInChanged = JSON.stringify(draft) !== JSON.stringify(thresholds);
  const changed = builtInChanged || edited.length > 0;

  const rows: AlertRow[] = [
    ...rangeMetrics.map(({ key, unit }) => ({
      key,
      unit,
      name: metricName(key),
      alerts: draft[key],
      set: (next: Alerts) => setDraft((prev) => ({ ...prev, [key]: next })),
    })),
    ...ownMeasures.map((m) => ({
      key: m.key,
      unit: m.unit,
      name: m.name,
      alerts: edits[m.key] ?? alertsOf(m),
      set: (next: Alerts) => setEdits((prev) => ({ ...prev, [m.key]: next })),
    })),
  ];

  const toggle = (key: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (!next.delete(key)) next.add(key);
      return next;
    });

  const save = async () => {
    setSaving(true);
    let failed: string | undefined;
    try {
      if (builtInChanged) {
        const saved = await thresholdsApi.update(draft);
        setThresholds(saved);
        setDraft(structuredClone(saved));
      }
      let list = custom;
      for (const measure of edited) {
        failed = measure.name;
        const saved = await customMeasuresApi.update(measure.key, edits[measure.key]);
        list = list.map((m) => (m.key === saved.key ? saved : m));
        setCustom(list);
      }
      setUpdatedAt(new Date().toISOString());
      toast.success(t('saved'));
    } catch (err) {
      if (err instanceof ApiError && err.message === 'UNAUTHORIZED') toast.error(t('sessionExpired'));
      else if (failed && err instanceof ApiError && err.message === 'MEASURE_THRESHOLDS') toast.error(`${failed}: ${tCustom('errors.MEASURE_THRESHOLDS')}`);
      else toast.error(err instanceof ApiError && err.status === 400 ? validationMessage(err) : t('saveError'));
    } finally {
      setSaving(false);
    }
  };

  // La API devuelve un código y la medida afectada; el texto se muestra en el idioma de la app.
  const validationMessage = (err: ApiError) => {
    const { code, metric } = (err.data ?? {}) as { code?: string; metric?: string };
    if (!code || !t.has(`errors.${code}`)) return t('saveError');
    const metricLabel = metric && isExtraMeasure(metric) ? tExtra(metric) : metric && t.has(`metrics.${metric}`) ? t(`metrics.${metric}`) : '';
    return t(`errors.${code}`, { metric: metricLabel });
  };

  // Cambios sin guardar: se avisa a la pantalla principal y al cerrar o recargar la pestaña.
  useEffect(() => {
    onDirtyChange?.(changed);
    if (!changed) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [changed, onDirtyChange]);
  useEffect(() => () => onDirtyChange?.(false), [onDirtyChange]);
  return (
    <section className="divide-y divide-border animate-in fade-in duration-200">
      {rangeMetrics.some(({ key }) => isExtraMeasure(key)) && (
        <p className="px-5 py-3 text-xs text-muted-foreground">{t('orientative')}</p>
      )}
      {/* Una fila por medida, que se despliega para cambiar sus avisos. */}
      {/* Dos columnas independientes: lo plegado no deja hueco al lado de lo desplegado.
          En una columna, `contents` y `order` mantienen el orden de la lista. */}
      <div className="flex flex-col gap-4 p-4 sm:p-5 lg:grid lg:grid-cols-2 lg:items-start">
        {[0, 1].map((column) => (
          <div key={column} className="contents lg:block lg:min-w-0 lg:space-y-4">
            {rows.map((row, index) => {
              if (index % 2 !== column) return null;
              const Icon = row.key === 'systolic' || row.key === 'diastolic' ? ICONS.bloodPressure : (ICONS[row.key as BuiltInMeasure] ?? Ruler);
              const expanded = open.has(row.key);
              return (
                <div key={row.key} style={{ order: index }} className="min-w-0 rounded-2xl border border-border p-3 sm:p-4">
                  <button
                    type="button"
                    aria-expanded={expanded}
                    onClick={() => toggle(row.key)}
                    className="flex w-full items-center gap-3 text-left rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span aria-hidden className="rounded-lg bg-primary/10 p-2 text-primary"><Icon size={18} /></span>
                    <span className="flex min-w-0 flex-1 flex-col items-start gap-1 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                      <span className="font-semibold">
                        {row.name} <span className="ml-1 text-xs font-normal text-muted-foreground">{row.unit}</span>
                      </span>
                      <Badge>{row.alerts.type ? t(`types.${row.alerts.type}`) : t('noType')}</Badge>
                    </span>
                    <ChevronDown size={16} aria-hidden className={`shrink-0 text-muted-foreground transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`} />
                  </button>
                  <Collapse open={expanded}>
                    {/* El margen deja sitio al contorno de foco, que el plegado recortaría. */}
                    <div className="px-1 pt-4 pb-1">
                      <AlertFields row={row} />
                    </div>
                  </Collapse>
                </div>
              );
            })}
          </div>
        ))}
      </div>

      <div className="px-5 py-3 flex flex-wrap items-center gap-3 justify-end">
        <span className="mr-auto text-xs text-muted-foreground">
          {updatedAt
            ? t('lastUpdated', {
                date: new Date(updatedAt).toLocaleString(locale, { timeZone: APP_TIME_ZONE, dateStyle: 'short', timeStyle: 'short' }),
              })
            : t('neverUpdated')}
        </span>
        <Button variant="outline" onClick={() => setDraft(structuredClone(DEFAULT_THRESHOLDS))} className="gap-2">
          <RotateCcw size={16} /> {t('restoreDefaults')}
        </Button>
        <Button onClick={save} disabled={saving || !changed} className="gap-2">
          {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} {t('save')}
        </Button>
      </div>
    </section>
  );
}
