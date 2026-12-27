'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { FileText, ListChecks, ListX } from 'lucide-react';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useMeasures } from '@/components/measures-provider';
import { useReportTemplates } from './report-templates-provider';
import { useShortMeasureName } from '@/hooks/useMeasureName';
import { CHART_MEASURE, isProfileMeasure, type ProfileMeasure } from '@/lib/measures';
import { isCustomKey } from '@/lib/custom-measures';
import { useCustomMeasures } from '@/components/custom-measures-provider';
import { useCurrentProfile } from '@/components/profiles/profile-context';
import { PROFILE_PARAM } from '@/lib/profile-choice';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { REPORT_CHARTS, REPORT_PRESETS, REPORT_TYPES, TEMPLATE_PARAM, presetPeriod, reportQuery, type ReportChart, type ReportPreset, type ReportEvents, type ReportSection, type ReportType } from '@/lib/report';

/** Valor de «Ninguna» en el selector. */
const NONE = 'none';
const measureOf = (chart: ReportChart): ProfileMeasure => (isCustomKey(chart) ? chart : CHART_MEASURE[chart]);

const LABEL = 'text-xs font-bold text-muted-foreground uppercase tracking-wider';

/** Diálogo para elegir el periodo y las secciones del informe; abre la página del informe. */
export function ReportDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const t = useTranslations();
  const locale = useLocale();
  // El informe es del perfil abierto.
  const profile = useCurrentProfile();
  const router = useRouter();
  const [type, setType] = useState<ReportType>('simple');
  const [preset, setPreset] = useState<ReportPreset | 'custom'>('3m');
  const [custom, setCustom] = useState(() => presetPeriod('3m'));
  const [eventsMode, setEventsMode] = useState<ReportEvents>('all');
  // Solo las gráficas de las medidas que lleva el perfil.
  const measures = useMeasures();
  const { custom: ownMeasures } = useCustomMeasures();
  const ownCharts = ownMeasures.filter((m) => !m.archived && measures.includes(m.key)).map((m) => m.key);
  const charts: ReportChart[] = [...REPORT_CHARTS.filter((c) => measures.includes(CHART_MEASURE[c])), ...ownCharts];
  const available: ReportSection[] = [...charts, 'events'];
  // Se guardan las que se quitan: así entran solas las medidas que llegan después (las propias).
  const [unchecked, setUnchecked] = useState<ReportSection[]>([]);
  // Por si las medidas cambian con el diálogo montado.
  const sections = available.filter((s) => !unchecked.includes(s));

  // La plantilla solo marca sus medidas: el tipo, el periodo y los eventos se quedan como están.
  const { templates } = useReportTemplates();
  const measureName = useShortMeasureName();
  const [templateId, setTemplateId] = useState(NONE);
  const template = templates.find((item) => item.id === templateId);
  const choose = (id: string) => {
    const next = templates.find((item) => item.id === id);
    setTemplateId(id);
    setUnchecked((prev) => [
      ...prev.filter((s) => s === 'events'),
      ...(next ? charts.filter((c) => !next.measures.includes(measureOf(c))) : []),
    ]);
  };
  const changed = template && charts.some((c) => unchecked.includes(c) === template.measures.includes(measureOf(c)));
  const missing = (template?.measures ?? []).filter((m): m is ProfileMeasure => isProfileMeasure(m) && !measures.includes(m)).map(measureName).filter(Boolean);

  const period = preset === 'custom' ? custom : presetPeriod(preset);
  const valid = sections.length > 0 && !!period.from && !!period.to && period.from <= period.to;
  const sectionLabel = (s: ReportSection) => (s === 'events' ? t('Report.events') : measureName(measureOf(s)));
  const toggle = (s: ReportSection) =>
    setUnchecked(prev => (prev.includes(s) ? prev.filter(x => x !== s) : [...prev, s]));
  // El botón de «todas» solo toca las medidas: los eventos van aparte.
  const selected = charts.filter((c) => !unchecked.includes(c)).length;
  const allSelected = selected === charts.length;
  const toggleAll = () =>
    setUnchecked(prev => {
      const others = prev.filter((s) => !(charts as ReportSection[]).includes(s));
      return allSelected ? [...others, ...charts] : others;
    });

  return (
    // Como las demás ventanas (MODALES.md): en el móvil el cuerpo se desplaza y los botones
    // quedan siempre a la vista.
    <ConfirmDialog
      open={open}
      icon={<FileText size={22} />}
      title={t('Report.dialogTitle')}
      confirmLabel={t('Report.generate')}
      cancelLabel={t('History.cancel')}
      confirmDisabled={!valid}
      noAutoFocus
      onConfirm={() => router.push(`/${locale}/informe?${reportQuery(type, period, sections, eventsMode)}${profile ? `&${PROFILE_PARAM}=${encodeURIComponent(profile.id)}` : ''}${template ? `&${TEMPLATE_PARAM}=${template.id}` : ''}`)}
      onCancel={() => onOpenChange(false)}
    >
      <div className="space-y-2">
        <p className={LABEL}>{t('Report.type')}</p>
        <div className="grid grid-cols-2 gap-2">
          {REPORT_TYPES.map(r => (
            <button
              key={r}
              type="button"
              aria-pressed={type === r}
              onClick={() => setType(r)}
              className={`rounded-lg border p-3 text-left transition-colors ${type === r ? 'border-primary bg-primary/10' : 'border-border hover:bg-muted'}`}
            >
              <span className="block text-sm font-semibold text-foreground">{t(`Report.types.${r}`)}</span>
              <span className="block text-xs text-muted-foreground mt-0.5">{t(`Report.typeHints.${r}`)}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-2">
        <p className={LABEL}>{t('Report.period')}</p>
        <div className="flex flex-wrap gap-2">
          {[...REPORT_PRESETS, 'custom' as const].map(p => (
            <Button key={p} type="button" size="sm" variant={preset === p ? 'default' : 'outline'} aria-pressed={preset === p} onClick={() => setPreset(p)}>
              {t(`Report.presets.${p}`)}
            </Button>
          ))}
        </div>
        {preset === 'custom' && (
          <div className="grid grid-cols-2 gap-3 pt-1">
            <label className="space-y-1">
              <span className={LABEL}>{t('Report.from')}</span>
              <Input type="date" value={custom.from} max={custom.to} onChange={e => setCustom(c => ({ ...c, from: e.target.value }))} />
            </label>
            <label className="space-y-1">
              <span className={LABEL}>{t('Report.to')}</span>
              <Input type="date" value={custom.to} min={custom.from} onChange={e => setCustom(c => ({ ...c, to: e.target.value }))} />
            </label>
          </div>
        )}
      </div>

      <div role="group" aria-labelledby="report-include" className="space-y-3 rounded-2xl border border-border p-4">
        <div className="flex flex-wrap items-center justify-end gap-2">
          <p id="report-include" className={LABEL}>{t('Report.include')}</p>
          {charts.length > 0 && <Badge tone="count">{t('Report.selected', { selected, total: charts.length })}</Badge>}
          {charts.length > 0 && (
            <Button type="button" size="icon" variant="outline" className="ml-auto h-9 w-9" onClick={toggleAll}
              aria-label={t(allSelected ? 'Report.clearAll' : 'Report.selectAll')} title={t(allSelected ? 'Report.clearAll' : 'Report.selectAll')}>
              {allSelected ? <ListX aria-hidden /> : <ListChecks aria-hidden />}
            </Button>
          )}
        </div>
        {templates.length > 0 && (
          <div className="space-y-2">
            <span aria-hidden className="block text-sm font-medium text-foreground">{t('Report.template')}</span>
            <Select value={template ? templateId : NONE} onValueChange={choose}>
              <SelectTrigger className="w-64 max-w-full" aria-label={t('Report.template')}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>{t('Report.noTemplate')}</SelectItem>
                {templates.map((item) => <SelectItem key={item.id} value={item.id}>{item.name}</SelectItem>)}
              </SelectContent>
            </Select>
            {changed && <p role="status" className="text-xs text-muted-foreground">{t('Report.templateChanged')}</p>}
            {missing.length > 0 && <p className="text-xs text-muted-foreground">{t('Report.templateMissing', { names: missing.join(', ') })}</p>}
          </div>
        )}
        <div className="grid grid-cols-2 gap-2">
          {charts.map(s => (
            <label key={s} className="flex items-center gap-2 text-sm text-foreground cursor-pointer">
              <input type="checkbox" className="h-4 w-4 shrink-0 accent-primary" checked={sections.includes(s)} onChange={() => toggle(s)} />
              {sectionLabel(s)}
            </label>
          ))}
        </div>
        {/* Eventos: la casilla y cómo se listan, separados de las medidas por una línea. */}
        <div className="space-y-2 border-t border-border pt-3">
          <label className="flex items-center gap-2 text-sm font-medium text-foreground cursor-pointer">
            <input type="checkbox" className="h-4 w-4 accent-primary" checked={sections.includes('events')} onChange={() => toggle('events')} />
            {sectionLabel('events')}
          </label>
        {sections.includes('events') && (
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={t('Report.events')}>
            {(['all', 'last'] as const).map(mode => (
              <Button key={mode} type="button" size="sm" role="radio" aria-checked={eventsMode === mode}
                variant={eventsMode === mode ? 'default' : 'outline'} className="h-auto min-h-8 whitespace-normal" onClick={() => setEventsMode(mode)}>
                {t(mode === 'all' ? 'Report.eventsAll' : 'Report.eventsLast')}
              </Button>
            ))}
          </div>
        )}
        {sections.includes('events') && (
          <p className="text-xs text-muted-foreground">
            {t(eventsMode === 'all' ? 'Report.eventsAllHint' : 'Report.eventsLastHint')}
          </p>
        )}
        </div>
      </div>
    </ConfirmDialog>
  );
}
