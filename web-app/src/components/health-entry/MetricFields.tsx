'use client';

import { useTranslations } from 'next-intl';
import { useFormContext, useFormState, useWatch, type Control } from 'react-hook-form';
import { useState, useSyncExternalStore } from 'react';
import { DeviceAction } from './DeviceAction';
import { groupOf } from '@/lib/custom-measures';
import { useIsMobile } from '@/hooks/useMediaQuery';
import { toast } from 'sonner';
import { Bluetooth, ChevronDown, Heart, Loader2, Scale, TestTube, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Collapse } from '@/components/ui/collapse';
import { Button } from '@/components/ui/button';
import { hasBluetooth, readHealthDevice, type ReadableKind } from '@/lib/bluetooth/device';
import { parseBloodPressure, parseGlucose, parseOximeter, parseTemperature } from '@/lib/bluetooth/health-measurements';
import type { Readings } from '@/lib/source';
import { INPUT_PLACEHOLDER, SELECT_PLACEHOLDER } from './placeholder-style';
import { useMetricManager } from '@/hooks/useMetricManager';
import { useMeasures } from '@/components/measures-provider';
import type { ProfileMeasure } from '@/lib/measures';
import { useMeasureName } from '@/hooks/useMeasureName';
import { EXTRA_KEYS, EXTRA_MEASURES, type ExtraMeasure } from '@/lib/extra-measures';
import { useCustomMeasures } from '@/components/custom-measures-provider';
import type { CustomMeasure } from '@/lib/custom-measures';
import type { MetricFormInput, MetricFormValues } from '@/lib/schemas';
import type { SelectOption } from '@/lib/options';
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

/** Un valor de ejemplo para el campo vacío: el punto medio de lo normal, o de lo posible. */
function exampleValue(key: ExtraMeasure): string {
  const { min, max, decimals, thresholds } = EXTRA_MEASURES[key];
  const lo = thresholds.warning.min ?? min;
  const hi = thresholds.warning.max ?? Math.min(max, lo * 2);
  return ((lo + hi) / 2).toFixed(decimals);
}

const subscribe = () => () => {};

const NUMBER_INPUT_CLASS =
  `text-center font-mono bg-background border-input text-foreground [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none ${INPUT_PLACEHOLDER}`;

export type MetricControl = Control<MetricFormInput, unknown, MetricFormValues>;

/**
 * "Indica al menos una medición": junto a los botones, porque no es culpa de un campo.
 * Desaparece en cuanto se escribe algún valor.
 */
export function NoValuesError({ control }: { control: MetricControl }) {
  const t = useTranslations();
  const { errors } = useFormState({ control });
  const values = useWatch({ control, name: ['bloodPressure', 'pulse', 'spo2', 'ca125', 'weight', ...EXTRA_KEYS] });
  const custom = useWatch({ control, name: 'custom' });
  if (!('noValues' in errors) || values.some(Boolean) || Object.values(custom ?? {}).some(Boolean)) return null;
  return (
    <p role="alert" className="text-sm font-medium text-metric-alert text-right">
      {t('Validation.noValues')}
    </p>
  );
}

/** Lo que rellena cada aparato: el tensiómetro y el pulsioxímetro dan además el pulso. */
const PARSERS: Record<ReadableKind, (data: DataView) => { value: string; pulse?: number } | null> = {
  bloodPressure: (data) => {
    const read = parseBloodPressure(data);
    return read && { value: read.bloodPressure, pulse: read.pulse };
  },
  spo2: (data) => {
    const read = parseOximeter(data);
    return read && { value: String(read.spo2), pulse: read.pulse };
  },
  glucose: (data) => {
    const value = parseGlucose(data);
    return value === null ? null : { value: String(value) };
  },
  temperature: (data) => {
    const value = parseTemperature(data);
    return value === null ? null : { value: String(value) };
  },
};

/** Botón «Leer con el dispositivo»: espera la medición de un aparato Bluetooth. */
function ReadFromDevice({ kind, measure, fillPulse, onValue, onDeviceRead }: {
  kind: ReadableKind;
  measure: string;
  /** El pulso solo se rellena si está en el registro. */
  fillPulse?: boolean;
  onValue: (value: string) => void;
  onDeviceRead?: (read: Readings) => void;
}) {
  const { setValue } = useFormContext<MetricFormInput>();
  const t = useTranslations('Sensor');
  const available = useSyncExternalStore(subscribe, hasBluetooth, () => false);
  const [reading, setReading] = useState(false);
  if (!available) return null;

  async function read() {
    setReading(true);
    try {
      const { value, name } = await readHealthDevice(kind, PARSERS[kind]);
      onValue(value.value);
      const pulse = value.pulse && fillPulse ? String(value.pulse) : undefined;
      if (pulse) setValue('pulse', pulse, { shouldDirty: true });
      onDeviceRead?.({ [kind]: { value: value.value, name }, ...(pulse ? { pulse: { value: pulse, name } } : {}) });
      toast.success(t('readDone', { name }));
    } catch (error) {
      // Lista cerrada sin elegir ningún aparato: no es un fallo.
      if (!(error instanceof DOMException && error.name === 'NotFoundError')) toast.error(t('readFailed'));
    } finally {
      setReading(false);
    }
  }

  return (
    <Button type="button" variant="outline" size="icon" className="shrink-0" disabled={reading} aria-label={reading ? t('reading') : t('readMeasure', { name: measure })} title={t('readMeasure', { name: measure })} onClick={read}>
      {reading ? <Loader2 size={18} className="animate-spin" aria-hidden /> : <Bluetooth size={18} aria-hidden />}
    </Button>
  );
}

/** La × que quita una medida del registro. */
function RemoveButton({ name, onClick }: { name: string; onClick: () => void }) {
  const t = useTranslations('NewEntry');
  return (
    <button
      type="button"
      aria-label={t('remove', { name })}
      title={t('remove', { name })}
      onClick={onClick}
      className="-my-1.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <X size={14} aria-hidden />
    </button>
  );
}

/** «Glucosa (mg/dL)»: el nombre y, detrás, la unidad en pequeño y gris. */
function UnitText({ label }: { label: string }) {
  const [, name, unit] = label.match(/^(.*) \(([^()]+)\)$/) ?? [null, label, ''];
  return (
    <>
      {name}
      {unit && <>{' '}<span className="text-xs font-normal text-muted-foreground">{unit}</span></>}
    </>
  );
}

/** La etiqueta y, si se puede quitar, la × a su derecha. */
function FieldTitle({ label, name, onRemove }: { label: string; name: string; onRemove?: () => void }) {
  return (
    <div className="flex items-center justify-between gap-1">
      <FormLabel><UnitText label={label} /></FormLabel>
      {onRemove && <RemoveButton name={name} onClick={onRemove} />}
    </div>
  );
}

/** Un análisis, en una línea: son muchos y con campos grandes llenarían la pantalla. */
function LabRow({ control, name, label, removeName, placeholder, onRemove, hidden }: {
  control: MetricControl;
  name: 'ca125' | 'hba1c' | `custom.${string}`;
  label: string;
  removeName: string;
  placeholder: string;
  onRemove?: () => void;
  hidden: boolean;
}) {
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem className={`flex flex-wrap items-center gap-x-2 space-y-0 px-3 py-1.5 ${hidden ? 'hidden' : ''}`}>
          <FormLabel className="min-w-0 flex-1"><UnitText label={label} /></FormLabel>
          <FormControl>
            <Input
              type="number"
              inputMode="decimal"
              step="any"
              placeholder={placeholder}
              className={`w-20 ${NUMBER_INPUT_CLASS}`}
              {...field}
              value={(field.value as string) || ''}
            />
          </FormControl>
          {onRemove && <RemoveButton name={removeName} onClick={onRemove} />}
          <FormMessage className="w-full text-right" />
        </FormItem>
      )}
    />
  );
}

interface LabItem {
  key: string;
  name: 'ca125' | 'hba1c' | `custom.${string}`;
  label: string;
  removeName: string;
  placeholder: string;
  onRemove?: () => void;
}

/** Bloque plegable de análisis, con buscador cuando son muchos. */
function LabBlock({ control, items, startClosed }: { control: MetricControl; items: LabItem[]; startClosed: boolean }) {
  const t = useTranslations();
  const { errors } = useFormState({ control });
  // Al editar uno con muchos valores, plegado.
  const [opened, setOpened] = useState(() => !(startClosed && items.length > 4));
  const [query, setQuery] = useState('');
  const failed = items.some((item) => {
    const [first, id] = item.name.split('.');
    const error = errors[first as keyof typeof errors] as Record<string, unknown> | undefined;
    return Boolean(id ? error?.[id] : error);
  });
  // Un valor con error no se queda escondido.
  const open = opened || failed;
  const wanted = query.trim().toLowerCase();

  return (
    <div className="@3xl:col-span-12 overflow-hidden rounded-xl border border-border bg-muted/30">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpened(!open)}
        className="flex w-full items-center gap-2 px-4 py-3 text-left font-bold text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        <TestTube size={18} aria-hidden />
        <span className="min-w-0 flex-1">{t('Form.labData')}</span>
        <Badge tone="count">{t('NewEntry.values', { count: items.length })}</Badge>
        <ChevronDown size={18} aria-hidden className={`shrink-0 text-muted-foreground transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
      </button>
      <Collapse open={open}>
        <div className="border-t border-border">
          {items.length > 8 && (
            <div className="px-3 pt-3 sm:w-72">
              <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('NewEntry.searchValue')} aria-label={t('NewEntry.searchValue')} className="bg-background" />
            </div>
          )}
          <div className="grid grid-cols-1 gap-x-6 py-1.5 @3xl:grid-cols-2">
            {items.map(({ key, ...item }) => (
              <LabRow key={key} control={control} {...item} hidden={!item.removeName.toLowerCase().includes(wanted)} />
            ))}
          </div>
        </div>
      </Collapse>
    </div>
  );
}

/** Campo de texto corto centrado (tensión, pulso, SpO2, peso). */
function ValueField({ control, name, label, placeholder, type = 'number', width = '@xl:w-16', buttonWidth, readWith, fillPulse, onDeviceRead, action, measure, onRemove }: {
  /** Ancho del campo en pantallas anchas, según lo que cabe en él. */
  width?: string;
  buttonWidth?: string;
  fillPulse?: boolean;
  onDeviceRead?: (read: Readings) => void;
  control: MetricControl;
  name: 'bloodPressure' | 'pulse' | 'spo2' | 'ca125' | 'weight' | ExtraMeasure;
  label: string;
  placeholder: string;
  type?: 'number' | 'text';
  /** Aparato Bluetooth del que se puede leer el valor (glucómetro o termómetro). */
  readWith?: ReadableKind;
  /** Botón junto al campo (medir el pulso). */
  action?: React.ReactNode;
  /** Nombre de la medida, para su ×. */
  measure: string;
  onRemove?: () => void;
}) {
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FieldTitle label={label} name={measure} onRemove={onRemove} />
          <DeviceAction width={width} buttonWidth={buttonWidth} action={readWith ? <ReadFromDevice kind={readWith} measure={measure} fillPulse={fillPulse} onValue={field.onChange} onDeviceRead={onDeviceRead} /> : action}>
            {(inputClass) => (
              <FormControl>
                <Input
                  type={type}
                  inputMode={type === 'number' ? 'decimal' : 'text'}
                  placeholder={placeholder}
                  className={`${NUMBER_INPUT_CLASS} ${inputClass}`}
                  {...field}
                  value={field.value || ''}
                />
              </FormControl>
            )}
          </DeviceAction>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

/** Campo de una medida propia: su valor va en `custom.<id>` del formulario. */
function CustomField({ control, measure, example, onRemove }: { control: MetricControl; measure: CustomMeasure; example: boolean; onRemove?: () => void }) {
  const id = measure.key.slice('custom:'.length);
  const { min, max, decimals } = measure;
  const lo = measure.warning.min ?? min;
  const hi = measure.warning.max ?? Math.min(max, lo * 2);
  return (
    <FormField
      control={control}
      name={`custom.${id}`}
      render={({ field }) => (
        <FormItem>
          <FieldTitle label={`${measure.name}${measure.unit ? ` (${measure.unit})` : ''}`} name={measure.name} onRemove={onRemove} />
          <FormControl>
            <Input
              type="number"
              inputMode="decimal"
              step="any"
              placeholder={example ? ((lo + hi) / 2).toFixed(decimals) : ''}
              className={`@xl:w-20 ${NUMBER_INPUT_CLASS}`}
              {...field}
              value={field.value || ''}
            />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

/** Desplegable de contexto o lugar. */
function OptionField({ control, name, label, placeholder, noneLabel, options, renderOption }: {
  control: MetricControl;
  name: 'measurementContext' | 'weightLocation';
  label: string;
  placeholder: string;
  /** Si se indica, añade una opción que deja el campo vacío (valor "-"). */
  noneLabel?: string;
  /** Las opciones; la archivada que el registro aún usa se mantiene. */
  options: (keep?: string | null) => SelectOption[];
  renderOption: (option: SelectOption) => string;
}) {
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel>{label}</FormLabel>
          <Select onValueChange={field.onChange} value={field.value || ''}>
            <FormControl>
              <SelectTrigger className={`bg-background border-input ${SELECT_PLACEHOLDER}`}>
                <SelectValue placeholder={placeholder} />
              </SelectTrigger>
            </FormControl>
            <SelectContent>
              {noneLabel && <SelectItem value="-">{noneLabel}</SelectItem>}
              {options(field.value).map((opt) => (
                <SelectItem key={opt.key} value={opt.key}>{renderOption(opt)}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

/**
 * Campos de un registro, compartidos por "nuevo" y "editar" para que no se desincronicen.
 * Se adapta al ancho de su contenedor (no al de la pantalla): en el formulario de la
 * página van en una fila; en el diálogo de editar, en dos.
 */
export function MetricFields({ control, examples = true, selected, onRemove, closedLab = false, actions, pulseAction, onDeviceRead }: {
  control: MetricControl;
  /** Quita una medida: en el móvil cada campo lleva su ×. */
  onRemove?: (measure: ProfileMeasure) => void;
  /** Empieza con los análisis plegados (al editar). */
  closedLab?: boolean;
  /** Medir el pulso con un aparato: va junto a su campo. */
  pulseAction?: React.ReactNode;
  /** Se ha leído de un aparato: los valores puestos y el nombre del aparato. */
  onDeviceRead?: (read: Readings) => void;
  /** Va detrás de los campos, antes de las notas. */
  actions?: React.ReactNode;
  /** Solo los campos de estas medidas (pantalla «Nuevo registro»); sin indicar, todas las del perfil. */
  selected?: readonly ProfileMeasure[];
  /** Valores de ejemplo en los campos vacíos; al editar no, para no confundirlos con datos. */
  examples?: boolean;
}) {
  const t = useTranslations();
  const { contextOptions, locationOptions, translateOption } = useMetricManager();
  const example = (value: string) => (examples ? value : '');
  const measureName = useMeasureName();
  // Solo las medidas que lleva el perfil; si falta un bloque, el otro ocupa toda la fila.
  const enabled = useMeasures();
  const measures = selected ? enabled.filter((m) => selected.includes(m)) : enabled;
  // Las propias activas, y dónde sale cada una: los análisis van en su bloque.
  const { custom } = useCustomMeasures();
  const own = custom.filter((m) => !m.archived && measures.includes(m.key));
  const labExtras = (['ca125', 'hba1c'] as const).filter((key) => measures.includes(key));
  const labOwn = own.filter((m) => m.group === 'lab');
  // Las constantes (glucosa, temperatura y las propias) van en «Datos fisiológicos»; el resto, aparte.
  const extras = EXTRA_KEYS.filter((key) => key !== 'hba1c' && measures.includes(key));
  const vitalExtras = extras.filter((key) => groupOf(key, custom) === 'vitals');
  const otherExtras = extras.filter((key) => groupOf(key, custom) !== 'vitals');
  const vitalOwn = own.filter((m) => m.group === 'vitals');
  const otherOwn = own.filter((m) => m.group === 'body');
  const vitals = measures.some((m) => m !== 'weight' && groupOf(m, custom) === 'vitals');
  const weight = measures.includes('weight');
  // La × solo en el móvil: en el ordenador se quita desmarcando en la lista.
  const isMobile = useIsMobile();
  const remove = (measure: ProfileMeasure) => (isMobile && onRemove ? () => onRemove(measure) : undefined);
  const field = (measure: ProfileMeasure) => ({ measure: measureName(measure), onRemove: remove(measure) });
  const customField = (m: CustomMeasure) => <CustomField key={m.key} control={control} measure={m} example={examples} onRemove={remove(m.key)} />;
  const extraField = (key: (typeof EXTRA_KEYS)[number]) => (
    <ValueField
      key={key}
      {...field(key)}
      control={control}
      name={key}
      label={`${measureName(key)} (${EXTRA_MEASURES[key].unit})`}
      placeholder={example(exampleValue(key))}
      // Grasa, agua o metabolismo llevan decimales o cuatro cifras.
      width={groupOf(key, custom) === 'vitals' ? '@xl:w-16' : '@xl:w-20'}
      readWith={key === 'glucose' || key === 'temperature' ? key : undefined}
      onDeviceRead={onDeviceRead}
    />
  );
  const lab: LabItem[] = [
    ...labExtras.map((key) => ({
      key,
      name: key,
      label: key === 'ca125' ? t('Form.ca125Label') : `${measureName(key)} (${EXTRA_MEASURES[key].unit})`,
      removeName: measureName(key),
      placeholder: example(key === 'ca125' ? '35.5' : exampleValue(key)),
      onRemove: remove(key),
    })),
    ...labOwn.map((m) => ({
      key: m.key,
      name: `custom.${m.key.slice('custom:'.length)}` as const,
      label: `${m.name}${m.unit ? ` (${m.unit})` : ''}`,
      removeName: m.name,
      placeholder: examples ? ((( m.warning.min ?? m.min) + (m.warning.max ?? Math.min(m.max, (m.warning.min ?? m.min) * 2))) / 2).toFixed(m.decimals) : '',
      onRemove: remove(m.key),
    })),
  ];

  return (
    <div className="@container">
      <div className="grid grid-cols-1 @3xl:grid-cols-12 gap-6">
        {/* DATOS FISIOLÓGICOS */}
        {vitals && (
        <div className={`${weight ? '@3xl:col-span-8' : '@3xl:col-span-12'} p-5 rounded-xl border border-border bg-muted/30`}>
          <div className="flex items-center gap-2 mb-4 text-foreground font-bold border-b border-border pb-2">
            <Heart size={18} /> {t('Form.physiologicalData')}
          </div>

          <div className="grid grid-cols-2 @xl:flex @xl:flex-wrap gap-x-3 gap-y-4 pt-2">
            <div className="col-span-2 @xl:w-44 @xl:flex-none">
              <OptionField
                control={control}
                name="measurementContext"
                label={t('Form.contextLabel')}
                placeholder={t('Form.contextPlaceholder')}
                noneLabel={t('Form.contextPlaceholder')}
                options={contextOptions}
                renderOption={(opt) => translateOption('ContextOptions', opt)}
              />
            </div>
            {measures.includes('bloodPressure') && (
            <div>
              <ValueField {...field('bloodPressure')} width="@xl:w-24" buttonWidth="@xl:w-32" readWith="bloodPressure" onDeviceRead={onDeviceRead} fillPulse={measures.includes('pulse')} control={control} name="bloodPressure" label={t('Form.bpLabel')} placeholder={example('120/80')} type="text" />
            </div>
            )}
            {measures.includes('pulse') && (
            <div>
              <ValueField {...field('pulse')} action={pulseAction} control={control} name="pulse" label={t('Form.pulseLabel')} placeholder={example('80')} />
            </div>
            )}
            {measures.includes('spo2') && (
            <div>
              <ValueField {...field('spo2')} readWith="spo2" onDeviceRead={onDeviceRead} fillPulse={measures.includes('pulse')} control={control} name="spo2" label={t('Form.spo2Label')} placeholder={example('98')} />
            </div>
            )}
            {vitalExtras.map((key) => <div key={key}>{extraField(key)}</div>)}
            {vitalOwn.map((m) => <div key={m.key}>{customField(m)}</div>)}
          </div>
        </div>
        )}

        {/* CONTROL DE PESO */}
        {weight && (
        <div className={`${vitals ? '@3xl:col-span-4' : '@3xl:col-span-12'} p-5 rounded-xl border border-border bg-muted/30 flex flex-col`}>
          <div className="flex items-center gap-2 mb-4 text-foreground font-bold border-b border-border pb-2">
            <Scale size={18} /> {t('Form.weightControl')}
          </div>
          <div className="flex flex-row gap-4 grow">
            <div className="flex-1 min-w-0 @xl:max-w-44">
              <OptionField
                control={control}
                name="weightLocation"
                label={t('Form.locationLabel')}
                placeholder={t('Form.locationPlaceholder')}
                options={locationOptions}
                renderOption={(opt) => translateOption('LocationOptions', opt)}
              />
            </div>
            <div className="w-24 shrink-0 @xl:w-20">
              <ValueField {...field('weight')} width="@xl:w-20" control={control} name="weight" label={`${measureName('weight')} (${t('Form.kgLabel')})`} placeholder={example('75.5')} />
            </div>
          </div>
        </div>

        )}

        {/* MEDIDAS DE SERIE NUEVAS (solo las que lleva el perfil) */}
        {(otherExtras.length > 0 || otherOwn.length > 0) && (
          <div className="@3xl:col-span-12 p-5 rounded-xl border border-border bg-muted/30">
            <div className="flex flex-wrap gap-4 [&>*]:w-40">
              {otherOwn.map(customField)}
              {otherExtras.map(extraField)}
            </div>
          </div>
        )}

        {/* ANÁLISIS: lo que sale de una analítica de sangre u orina */}
        {lab.length > 0 && <LabBlock control={control} items={lab} startClosed={closedLab} />}

        {actions && <div className="@3xl:col-span-12">{actions}</div>}

        {/* NOTAS */}
        <div className="@3xl:col-span-12">
          <FormField
            control={control}
            name="notes"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t('Form.notes')}</FormLabel>
                <FormControl>
                  <Textarea
                    placeholder={t('Form.notesPlaceholder')}
                    className={`resize-none h-20 bg-background border-input text-foreground ${INPUT_PLACEHOLDER}`}
                    {...field}
                    value={field.value || ''}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
      </div>
    </div>
  );
}
