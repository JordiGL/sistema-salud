'use client';

import { useEffect, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Loader2, RotateCcw, Save } from 'lucide-react';
import { thresholdsApi, ApiError } from '@/lib/api';
import { DEFAULT_THRESHOLDS, RangeMetric, ThresholdConfig } from '@/types/thresholds';
import { useThresholds } from './ThresholdsContext';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { APP_TIME_ZONE } from '@/config/time';
import { useIsMobile } from '@/hooks/useMediaQuery';
import { useMeasures } from '@/components/measures-provider';
import { EXTRA_KEYS, EXTRA_MEASURES, isExtraMeasure } from '@/lib/extra-measures';

const RANGE_METRICS: { key: RangeMetric; unit: string }[] = [
  { key: 'systolic', unit: 'mmHg' },
  { key: 'diastolic', unit: 'mmHg' },
  { key: 'pulse', unit: 'bpm' },
  { key: 'spo2', unit: '%' },
  { key: 'ca125', unit: 'U/ml' },
  ...EXTRA_KEYS.map((key) => ({ key, unit: EXTRA_MEASURES[key].unit })),
];

const LEVELS = ['warning', 'danger'] as const;
const SIDES = ['min', 'max'] as const;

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
        className="w-20 h-9 font-mono bg-background text-center placeholder:text-muted-foreground/40"
        aria-label={label}
      />
      {suffix && <span className="text-xs text-muted-foreground">{suffix}</span>}
    </div>
  );
}

/** Pantalla para configurar los umbrales clínicos (solo con sesión iniciada). */
export function ThresholdsSettings({ onDirtyChange }: {
  /** Avisa si hay cambios sin guardar (para confirmar antes de salir de la pantalla). */
  onDirtyChange?: (dirty: boolean) => void;
} = {}) {
  const t = useTranslations('Thresholds');
  const tExtra = useTranslations('ExtraMeasures');
  // Nombre de una medida: las de serie nuevas tienen el suyo propio.
  const metricName = (key: RangeMetric) => (isExtraMeasure(key) ? tExtra(key) : t(`metrics.${key}`));
  const measures = useMeasures();
  // Solo las medidas que lleva el perfil.
  const rangeMetrics = RANGE_METRICS.filter(({ key }) =>
    measures.includes(key === 'systolic' || key === 'diastolic' ? 'bloodPressure' : key),
  );
  const ca125 = measures.includes('ca125');
  const weight = measures.includes('weight');
  const locale = useLocale();
  const { thresholds, setThresholds } = useThresholds();
  const [draft, setDraft] = useState<ThresholdConfig>(() => structuredClone(thresholds));
  const [saving, setSaving] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);

  // Fecha del último guardado.
  useEffect(() => {
    thresholdsApi.getUpdatedAt().then(r => setUpdatedAt(r.updatedAt)).catch(() => {});
  }, []);

  const update = (mutate: (config: ThresholdConfig) => void) => {
    setDraft(prev => {
      const next = structuredClone(prev);
      mutate(next);
      return next;
    });
  };

  const save = async () => {
    setSaving(true);
    try {
      const saved = await thresholdsApi.update(draft);
      setThresholds(saved);
      setDraft(structuredClone(saved));
      setUpdatedAt(new Date().toISOString());
      toast.success(t('saved'));
    } catch (err) {
      if (err instanceof ApiError && err.message === 'UNAUTHORIZED') toast.error(t('sessionExpired'));
      else toast.error(err instanceof ApiError && err.status === 400 ? validationMessage(err) : t('saveError'));
    } finally {
      setSaving(false);
    }
  };

  const changed = JSON.stringify(draft) !== JSON.stringify(thresholds);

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
  const levelColor = (level: 'warning' | 'danger') => (level === 'danger' ? 'text-metric-alert' : 'text-metric-warning');
  const sideLabel = (side: 'min' | 'max') => (side === 'min' ? t('below') : t('above'));
  const isMobile = useIsMobile();

  return (
    <section className="divide-y divide-border animate-in fade-in duration-200">
      {rangeMetrics.some(({ key }) => isExtraMeasure(key)) && (
        <p className="px-5 py-3 text-xs text-muted-foreground">{t('orientative')}</p>
      )}
      {/* LÍMITES POR MEDIDA: en móvil un bloque por medida; en pantallas anchas, tabla */}
      {rangeMetrics.length === 0 ? null : isMobile ? (
        <div className="divide-y divide-border">
          {rangeMetrics.map(({ key, unit }) => (
            <div key={key} className="p-5 space-y-3">
              <h3 className="font-medium text-foreground">
                {metricName(key)} <span className="ml-1 text-xs text-muted-foreground font-normal">{unit}</span>
              </h3>
              <div className="grid grid-cols-[4.5rem_1fr_1fr] items-center gap-x-2 gap-y-2">
                {/* Cabecera una sola vez: "si es menor que" / "si es mayor que" */}
                <span />
                {SIDES.map(side => (
                  <span key={side} className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                    {sideLabel(side)}
                  </span>
                ))}
                {LEVELS.map(level => [
                  <span key={`${level}-label`} className={`text-sm font-semibold ${levelColor(level)}`}>{t(level)}</span>,
                  ...SIDES.map(side => (
                    <NumberInput
                      key={`${level}-${side}`}
                      label={`${metricName(key)} · ${t(level)} · ${sideLabel(side)}`}
                      value={draft[key][level][side]}
                      onChange={v => update(c => { c[key][level][side] = v; })}
                    />
                  )),
                ])}
              </div>
            </div>
          ))}
        </div>
      ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border/50 bg-muted/30">
                  <th rowSpan={2} className="text-left font-semibold px-5 py-3 align-bottom">{t('metric')}</th>
                  {LEVELS.map(level => (
                    <th key={level} colSpan={2} className={`px-3 pt-3 pb-1 font-semibold text-center ${levelColor(level)}`}>
                      {t(level)}
                    </th>
                  ))}
                </tr>
                <tr className="border-b border-border bg-muted/30">
                  {LEVELS.flatMap(level =>
                    SIDES.map(side => (
                      <th key={`${level}-${side}`} className="px-3 pb-3 text-[11px] font-bold text-muted-foreground uppercase tracking-wider text-center whitespace-nowrap">
                        {sideLabel(side)}
                      </th>
                    )),
                  )}
                </tr>
              </thead>
              <tbody>
                {rangeMetrics.map(({ key, unit }) => (
                  <tr key={key} className="border-b border-border last:border-0 hover:bg-hover/50 transition-colors">
                    <td className="px-5 py-3 whitespace-nowrap">
                      <span className="font-medium text-foreground">{metricName(key)}</span>
                      <span className="ml-2 text-xs text-muted-foreground">{unit}</span>
                    </td>
                    {LEVELS.flatMap(level =>
                      SIDES.map(side => (
                        <td key={`${level}-${side}`} className="px-3 py-3 text-center">
                          <NumberInput
                            label={`${metricName(key)} · ${t(level)} · ${sideLabel(side)}`}
                            value={draft[key][level][side]}
                            onChange={v => update(c => { c[key][level][side] = v; })}
                          />
                        </td>
                      )),
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
      )}

      {/* REGLAS DE TENDENCIA */}
      {(ca125 || weight) && (
      <div className="p-5 space-y-4">
        <h3 className="font-semibold">{t('trendRules')}</h3>

        <div className={ca125 && weight ? 'grid divide-y divide-border lg:grid-cols-2 lg:divide-x lg:divide-y-0' : 'grid'}>
          {ca125 && (
          <div className={weight ? 'space-y-3 pb-4 lg:pb-0 lg:pr-5' : 'space-y-3'}>
            <div className="font-medium">{t('metrics.ca125')}</div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-muted-foreground">
              <span className={`font-semibold ${levelColor('warning')}`}>{t('warning')}</span>
              <span>{t('ca125RiseText')}</span>
              <NumberInput
                label={t('ca125Rise')}
                suffix="%"
                value={draft.ca125.riseWarningPct}
                onChange={v => update(c => { c.ca125.riseWarningPct = v; })}
              />
            </div>
          </div>
          )}

          {weight && (
          <div className={ca125 ? 'space-y-3 pt-4 lg:pl-5 lg:pt-0' : 'space-y-3'}>
            <div className="font-medium">{t('metrics.weight')}</div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-muted-foreground">
              <span>{t('weightLossText')}</span>
              <NumberInput
                label={t('weightPeriod')}
                suffix={t('days')}
                value={draft.weight.periodDays}
                onChange={v => update(c => { c.weight.periodDays = v ?? DEFAULT_THRESHOLDS.weight.periodDays; })}
              />
            </div>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
              <div className="inline-flex items-center gap-2">
                <span className={`font-semibold ${levelColor('warning')}`}>{t('warning')}</span>
                <NumberInput
                  label={`${t('metrics.weight')} · ${t('warning')}`}
                  suffix="%"
                  value={draft.weight.lossWarningPct}
                  onChange={v => update(c => { c.weight.lossWarningPct = v; })}
                />
              </div>
              <div className="inline-flex items-center gap-2">
                <span className={`font-semibold ${levelColor('danger')}`}>{t('danger')}</span>
                <NumberInput
                  label={`${t('metrics.weight')} · ${t('danger')}`}
                  suffix="%"
                  value={draft.weight.lossDangerPct}
                  onChange={v => update(c => { c.weight.lossDangerPct = v; })}
                />
              </div>
            </div>
          </div>
          )}
        </div>
      </div>
      )}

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
