'use client';

import { useId, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Archive, ArchiveRestore, Plus, Ruler } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useCustomMeasures } from '@/components/custom-measures-provider';
import { ApiError, customMeasuresApi } from '@/lib/api';
import { MAX_CUSTOM_MEASURES, MEASURE_GROUPS, type CustomMeasure, type MeasureGroup } from '@/lib/custom-measures';
import { MEASURE_SUGGESTIONS, type MeasureSuggestion } from '@/lib/measure-suggestions';
import { SettingsCard, SettingsRows } from './settings-card';

const ERRORS = ['MEASURE_LIMIT', 'MEASURE_DUPLICATED', 'MEASURE_NAME', 'MEASURE_UNIT', 'MEASURE_LIMITS', 'MEASURE_DECIMALS', 'MEASURE_THRESHOLDS', 'MEASURE_GROUP'];

const toNumber = (text: string): number | null => (text.trim() === '' || Number.isNaN(Number(text)) ? null : Number(text));
const show = (value: number | null) => (value === null ? '' : String(value));

/** Una fila del formulario: el nombre a la izquierda y el campo a la derecha; si no cabe, encima. */
function FormRow({ label, htmlFor, dot, children }: { label: string; htmlFor?: string; dot?: string; children: React.ReactNode }) {
  const className = 'flex items-center gap-2 text-sm font-medium';
  const content = (
    <>
      {dot && <span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${dot}`} />}
      {label}
    </>
  );
  return (
    <div className="grid gap-1.5 @xs:grid-cols-[7.5rem_minmax(0,1fr)] @xs:items-center @xs:gap-3">
      {htmlFor ? <label htmlFor={htmlFor} className={className}>{content}</label> : <span className={className}>{content}</span>}
      {children}
    </div>
  );
}

/** Campo numérico con su nombre corto dentro («Más de 199»). `name` es el nombre completo para lectores de pantalla. */
function PrefixedNumber({ prefix, name, value, onChange, ...props }: {
  prefix: string;
  name: string;
  value: string;
  onChange: (value: string) => void;
} & Omit<React.ComponentProps<'input'>, 'value' | 'onChange' | 'name' | 'prefix' | 'type'>) {
  return (
    <label className="flex h-9 min-w-0 cursor-text items-center gap-2 rounded-md border border-input bg-background px-2.5 ring-offset-background focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2">
      <span className="shrink-0 text-xs text-muted-foreground">{prefix}</span>
      <input
        type="number"
        inputMode="decimal"
        step="any"
        {...props}
        aria-label={name}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full min-w-0 bg-transparent text-base outline-none [appearance:textfield] md:text-sm [&::-webkit-inner-spin-button]:appearance-none"
      />
    </label>
  );
}

interface Limits {
  warningMin: string;
  warningMax: string;
  dangerMin: string;
  dangerMax: string;
}

/** Los límites de aviso y de alerta: una fila por nivel, con su color. */
function ThresholdRows({ value, onChange, onBlur }: { value: Limits; onChange: (next: Limits) => void; onBlur?: () => void }) {
  const t = useTranslations('OptionLists.measures');
  const levels = [
    { label: t('warning'), dot: 'bg-metric-warning', min: 'warningMin', max: 'warningMax' },
    { label: t('danger'), dot: 'bg-metric-alert', min: 'dangerMin', max: 'dangerMax' },
  ] as const;
  return levels.map(({ label, dot, min, max }) => (
    <FormRow key={min} label={label} dot={dot}>
      <div className="grid grid-cols-2 gap-2">
        <PrefixedNumber prefix={t('less')} name={`${label}: ${t('less')}`} value={value[min]} onChange={(v) => onChange({ ...value, [min]: v })} onBlur={onBlur} />
        <PrefixedNumber prefix={t('more')} name={`${label}: ${t('more')}`} value={value[max]} onChange={(v) => onChange({ ...value, [max]: v })} onBlur={onBlur} />
      </div>
    </FormRow>
  ));
}

/** Una medida propia ya creada: nombre, unidad y avisos editables; archivar la quita de los formularios. */
function MeasureRow({ measure, onChange }: { measure: CustomMeasure; onChange: (data: Parameters<typeof customMeasuresApi.update>[1]) => Promise<void> }) {
  const t = useTranslations('OptionLists.measures');
  const [limits, setLimits] = useState({
    warningMin: show(measure.warning.min),
    warningMax: show(measure.warning.max),
    dangerMin: show(measure.danger.min),
    dangerMax: show(measure.danger.max),
  });
  const saveLimits = () =>
    onChange({
      warning: { min: toNumber(limits.warningMin), max: toNumber(limits.warningMax) },
      danger: { min: toNumber(limits.dangerMin), max: toNumber(limits.dangerMax) },
    });

  return (
    <div className={`space-y-2 p-2 ${measure.archived ? 'opacity-60' : ''}`}>
      <div className="flex items-center gap-2">
        <Input
          aria-label={t('name', { name: measure.name })}
          defaultValue={measure.name}
          maxLength={40}
          disabled={measure.archived}
          onBlur={(e) => {
            const next = e.target.value.trim();
            if (next && next !== measure.name) void onChange({ name: next });
            else e.target.value = measure.name;
          }}
          className="h-8 min-w-0 flex-1"
        />
        <Input
          aria-label={t('unit', { name: measure.name })}
          defaultValue={measure.unit}
          maxLength={12}
          disabled={measure.archived}
          onBlur={(e) => {
            const next = e.target.value.trim();
            if (next !== measure.unit) void onChange({ unit: next });
          }}
          className="h-8 w-20"
        />
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => void onChange({ archived: !measure.archived })}
          aria-label={t(measure.archived ? 'restore' : 'archive', { name: measure.name })}
          title={t(measure.archived ? 'restore' : 'archive', { name: measure.name })}
        >
          {measure.archived ? <ArchiveRestore size={16} /> : <Archive size={16} />}
        </Button>
      </div>
      {!measure.archived && (
        <details className="text-sm">
          <summary className="cursor-pointer text-xs font-medium text-muted-foreground">
            {t('limitsOf', { group: t(`groups.${measure.group}`), min: measure.min, max: measure.max })}
          </summary>
          <div className="@container pt-3">
            <div className="space-y-2.5">
              <ThresholdRows value={limits} onChange={setLimits} onBlur={() => void saveLimits()} />
            </div>
          </div>
        </details>
      )}
    </div>
  );
}

/** Formulario para crear una medida propia. */
function NewMeasure({ taken, onCreated }: { taken: readonly string[]; onCreated: (measure: CustomMeasure) => void }) {
  const t = useTranslations('OptionLists.measures');
  const id = useId();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState('');
  const [unit, setUnit] = useState('');
  const [decimals, setDecimals] = useState('0');
  const [min, setMin] = useState('');
  const [max, setMax] = useState('');
  const [group, setGroup] = useState<MeasureGroup>('lab');
  const [limits, setLimits] = useState({ warningMin: '', warningMax: '', dangerMin: '', dangerMax: '' });

  const lo = toNumber(min);
  const hi = toNumber(max);
  const valid = name.trim() !== '' && lo !== null && hi !== null && lo < hi;

  // Las que ya existen con ese nombre no se ofrecen otra vez.
  const suggestions = MEASURE_SUGGESTIONS.filter((s) => !taken.includes(t(`suggestions.${s.id}`).toLowerCase()));
  const [picked, setPicked] = useState('');
  const fill = (s: MeasureSuggestion) => {
    setPicked(s.id);
    setName(t(`suggestions.${s.id}`));
    setUnit(s.unit);
    setDecimals(String(s.decimals));
    setMin(String(s.min));
    setMax(String(s.max));
    setGroup(s.group);
    setLimits({
      warningMin: show(s.warning.min ?? null),
      warningMax: show(s.warning.max ?? null),
      dangerMin: show(s.danger.min ?? null),
      dangerMax: show(s.danger.max ?? null),
    });
  };

  const submit = async () => {
    if (!valid || lo === null || hi === null) return;
    setBusy(true);
    try {
      const created = await customMeasuresApi.add({
        name: name.trim(),
        unit: unit.trim(),
        decimals: Number(decimals),
        min: lo,
        max: hi,
        warning: { min: toNumber(limits.warningMin), max: toNumber(limits.warningMax) },
        danger: { min: toNumber(limits.dangerMin), max: toNumber(limits.dangerMax) },
        group,
      });
      onCreated(created);
      setPicked('');
      setName('');
      setUnit('');
      setMin('');
      setMax('');
      setLimits({ warningMin: '', warningMax: '', dangerMin: '', dangerMax: '' });
      setOpen(false);
    } catch (error) {
      const code = error instanceof ApiError ? error.message : '';
      toast.error(ERRORS.includes(code) ? t(`errors.${code}`) : t('errors.generic'));
    } finally {
      setBusy(false);
    }
  };

  if (!open) {
    return (
      <Button type="button" variant="outline" onClick={() => setOpen(true)}>
        <Plus size={16} /> {t('new')}
      </Button>
    );
  }

  return (
    <form
      className="space-y-5 rounded-xl border bg-muted/30 p-4"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <div className="@container">
        <div className="space-y-3.5">
          {suggestions.length > 0 && (
            <FormRow label={t('examples')}>
              <Select
                value={picked}
                onValueChange={(next) => {
                  const chosen = suggestions.find((s) => s.id === next);
                  if (chosen) fill(chosen);
                }}
              >
                <SelectTrigger className="h-9 w-52 max-w-full" aria-label={t('examples')}>
                  <SelectValue placeholder={t('examplesPlaceholder')} />
                </SelectTrigger>
                <SelectContent>
                  {suggestions.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {t(`suggestions.${s.id}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormRow>
          )}
          <FormRow label={t('newName')} htmlFor={`${id}-name`}>
            <Input id={`${id}-name`} value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder={t('namePlaceholder')} className="h-9" />
          </FormRow>
          <FormRow label={t('newUnit')} htmlFor={`${id}-unit`}>
            <div className="grid grid-cols-2 gap-2">
              <Input id={`${id}-unit`} value={unit} maxLength={12} onChange={(e) => setUnit(e.target.value)} placeholder="mg/dL" className="h-9" />
              <PrefixedNumber prefix={t('decimals')} name={t('decimals')} value={decimals} onChange={setDecimals} min={0} max={3} step={1} inputMode="numeric" />
            </div>
          </FormRow>
          <FormRow label={t('possible')}>
            <div className="grid grid-cols-2 gap-2">
              <PrefixedNumber prefix={t('low')} name={t('min')} value={min} onChange={setMin} />
              <PrefixedNumber prefix={t('high')} name={t('max')} value={max} onChange={setMax} />
            </div>
          </FormRow>
          <ThresholdRows value={limits} onChange={setLimits} />
          <p className="-mt-1.5 text-xs text-muted-foreground @xs:pl-[8.25rem]">{t(picked ? 'suggestionsHint' : 'thresholdsHint')}</p>
          <FormRow label={t('shownIn')}>
            <Segmented
              label={t('group')}
              value={group}
              onChange={setGroup}
              optionClassName="px-1"
              options={MEASURE_GROUPS.map((value) => ({ value, label: t(`groups.${value}`) }))}
            />
          </FormRow>
        </div>
      </div>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={() => setOpen(false)}>
          {t('cancel')}
        </Button>
        <Button type="submit" disabled={busy || !valid}>
          <Plus size={16} /> {t('add')}
        </Button>
      </div>
    </form>
  );
}

/** Tarjeta «Medidas propias» de la pestaña Listas (MEJORAS-25, punto 3). */
export function CustomMeasuresSettings() {
  const t = useTranslations('OptionLists.measures');
  const router = useRouter();
  const { custom, setCustom } = useCustomMeasures();
  const active = custom.filter((m) => !m.archived).length;

  // La lista de medidas activas del perfil la trae el servidor: se vuelve a pedir.
  const changed = (list: readonly CustomMeasure[]) => {
    setCustom(list);
    router.refresh();
  };

  const update = async (measure: CustomMeasure, data: Parameters<typeof customMeasuresApi.update>[1]) => {
    try {
      const saved = await customMeasuresApi.update(measure.key, data);
      changed(custom.map((m) => (m.key === saved.key ? saved : m)));
    } catch (error) {
      const code = error instanceof ApiError ? error.message : '';
      toast.error(ERRORS.includes(code) ? t(`errors.${code}`) : t('errors.generic'));
    }
  };

  return (
    <SettingsCard icon={<Ruler size={18} />} title={t('title')} description={t('description', { max: MAX_CUSTOM_MEASURES })}>
      {custom.length > 0 && (
        <SettingsRows>
          {custom.map((measure) => (
            <MeasureRow key={`${measure.key}-${measure.archived}`} measure={measure} onChange={(data) => update(measure, data)} />
          ))}
        </SettingsRows>
      )}
      {active < MAX_CUSTOM_MEASURES ? (
        <NewMeasure taken={custom.map((m) => m.name.toLowerCase())} onCreated={(created) => changed([...custom, created])} />
      ) : (
        <p className="text-sm text-muted-foreground">{t('errors.MEASURE_LIMIT')}</p>
      )}
    </SettingsCard>
  );
}
