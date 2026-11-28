'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Loader2, RotateCcw, Save } from 'lucide-react';
import { thresholdsApi, ApiError } from '@/lib/api';
import { DEFAULT_THRESHOLDS, RangeMetric, ThresholdConfig } from '@/types/thresholds';
import { useThresholds } from './ThresholdsContext';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';

const RANGE_METRICS: { key: RangeMetric; unit: string }[] = [
  { key: 'systolic', unit: 'mmHg' },
  { key: 'diastolic', unit: 'mmHg' },
  { key: 'pulse', unit: 'bpm' },
  { key: 'spo2', unit: '%' },
  { key: 'ca125', unit: 'U/ml' },
];

/** Campo numérico; vacío = sin límite (null). */
function NumberInput({ value, onChange, label, unit }: {
  value: number | null;
  onChange: (value: number | null) => void;
  label: string;
  unit: string;
}) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">{label}</span>
      <div className="flex items-center gap-2">
        <Input
          type="number"
          inputMode="decimal"
          min={0}
          step="any"
          value={value ?? ''}
          onChange={e => onChange(e.target.value === '' ? null : Number(e.target.value))}
          className="font-mono bg-background"
          aria-label={label}
        />
        <span className="text-xs text-muted-foreground w-10 shrink-0">{unit}</span>
      </div>
    </label>
  );
}

/** Pantalla para configurar los umbrales clínicos (solo con sesión iniciada). */
export function ThresholdsSettings() {
  const t = useTranslations('Thresholds');
  const { thresholds, setThresholds } = useThresholds();
  const [draft, setDraft] = useState<ThresholdConfig>(() => structuredClone(thresholds));
  const [saving, setSaving] = useState(false);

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
      toast.success(t('saved'));
    } catch (err) {
      if (err instanceof ApiError && err.message === 'UNAUTHORIZED') toast.error(t('sessionExpired'));
      else toast.error(err instanceof ApiError && err.status === 400 ? err.message : t('saveError'));
    } finally {
      setSaving(false);
    }
  };

  const changed = JSON.stringify(draft) !== JSON.stringify(thresholds);

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-500">
      <p className="text-sm text-muted-foreground max-w-3xl">{t('intro')}</p>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {RANGE_METRICS.map(({ key, unit }) => (
          <Card key={key} className="rounded-2xl">
            <CardHeader className="pb-2">
              <CardTitle className="text-base">{t(`metrics.${key}`)}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {(['warning', 'danger'] as const).map(level => (
                <div key={level} className="space-y-2">
                  <div className={`text-sm font-semibold ${level === 'danger' ? 'text-metric-alert' : 'text-metric-warning'}`}>
                    {t(level)}
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <NumberInput
                      label={t('below')}
                      unit={unit}
                      value={draft[key][level].min}
                      onChange={v => update(c => { c[key][level].min = v; })}
                    />
                    <NumberInput
                      label={t('above')}
                      unit={unit}
                      value={draft[key][level].max}
                      onChange={v => update(c => { c[key][level].max = v; })}
                    />
                  </div>
                </div>
              ))}

              {key === 'ca125' && (
                <NumberInput
                  label={t('ca125Rise')}
                  unit="%"
                  value={draft.ca125.riseWarningPct}
                  onChange={v => update(c => { c.ca125.riseWarningPct = v; })}
                />
              )}
            </CardContent>
          </Card>
        ))}

        <Card className="rounded-2xl">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">{t('metrics.weight')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-xs text-muted-foreground">{t('weightHelp')}</p>
            <div className="grid grid-cols-2 gap-3">
              <NumberInput
                label={`${t('warning')} · ${t('weightLoss')}`}
                unit="%"
                value={draft.weight.lossWarningPct}
                onChange={v => update(c => { c.weight.lossWarningPct = v; })}
              />
              <NumberInput
                label={`${t('danger')} · ${t('weightLoss')}`}
                unit="%"
                value={draft.weight.lossDangerPct}
                onChange={v => update(c => { c.weight.lossDangerPct = v; })}
              />
            </div>
            <NumberInput
              label={t('weightPeriod')}
              unit={t('days')}
              value={draft.weight.periodDays}
              onChange={v => update(c => { c.weight.periodDays = v ?? DEFAULT_THRESHOLDS.weight.periodDays; })}
            />
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-wrap gap-3 justify-end">
        <Button variant="outline" onClick={() => setDraft(structuredClone(DEFAULT_THRESHOLDS))} className="gap-2">
          <RotateCcw size={16} /> {t('restoreDefaults')}
        </Button>
        <Button onClick={save} disabled={saving || !changed} className="gap-2">
          {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} {t('save')}
        </Button>
      </div>
    </div>
  );
}
