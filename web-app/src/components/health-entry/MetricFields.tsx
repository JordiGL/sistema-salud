'use client';

import { keepCase } from '@/lib/keep-case';
import { useTranslations } from 'next-intl';
import { useFormState, useWatch, type Control } from 'react-hook-form';
import { useState, useSyncExternalStore } from 'react';
import { toast } from 'sonner';
import { Bluetooth, Heart, Scale, TestTube } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { hasBluetooth, readHealthDevice } from '@/lib/bluetooth/device';
import { parseGlucose, parseTemperature } from '@/lib/bluetooth/health-measurements';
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

export const LABEL_CLASS = 'text-xs font-bold text-muted-foreground uppercase tracking-wider';
const NUMBER_INPUT_CLASS =
  `text-center font-mono bg-background border-input text-foreground ${INPUT_PLACEHOLDER}`;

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

const PARSERS = { glucose: parseGlucose, temperature: parseTemperature } as const;

/** Botón «Leer con el aparato»: pide la última medición a un glucómetro o termómetro Bluetooth. */
function ReadFromDevice({ kind, onValue }: { kind: 'glucose' | 'temperature'; onValue: (value: number) => void }) {
  const t = useTranslations('Sensor');
  const available = useSyncExternalStore(subscribe, hasBluetooth, () => false);
  const [reading, setReading] = useState(false);
  if (!available) return null;

  async function read() {
    setReading(true);
    try {
      const { value, name } = await readHealthDevice(kind, PARSERS[kind]);
      onValue(value);
      toast.success(t('readDone', { name }));
    } catch (error) {
      // Lista cerrada sin elegir ningún aparato: no es un fallo.
      if (!(error instanceof DOMException && error.name === 'NotFoundError')) toast.error(t('readFailed'));
    } finally {
      setReading(false);
    }
  }

  return (
    <Button type="button" variant="outline" size="sm" className="ml-auto flex w-fit gap-1.5" disabled={reading} aria-label={reading ? undefined : t('read')} title={t('read')} onClick={read}>
      <Bluetooth size={14} aria-hidden /> {t(reading ? 'reading' : 'readShort')}
    </Button>
  );
}

/** Campo de texto corto centrado (tensión, pulso, SpO2, CA125, peso). */
function ValueField({ control, name, label, placeholder, type = 'number', readWith }: {
  control: MetricControl;
  name: 'bloodPressure' | 'pulse' | 'spo2' | 'ca125' | 'weight' | ExtraMeasure;
  label: string;
  placeholder: string;
  type?: 'number' | 'text';
  /** Aparato Bluetooth del que se puede leer el valor (glucómetro o termómetro). */
  readWith?: 'glucose' | 'temperature';
}) {
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel className={LABEL_CLASS}>{keepCase(label)}</FormLabel>
          <FormControl>
            <Input
              type={type}
              inputMode={type === 'number' ? 'decimal' : 'text'}
              placeholder={placeholder}
              className={NUMBER_INPUT_CLASS}
              {...field}
              value={field.value || ''}
            />
          </FormControl>
          {readWith && <ReadFromDevice kind={readWith} onValue={(value) => field.onChange(String(value))} />}
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

/** Campo de una medida propia: su valor va en `custom.<id>` del formulario. */
function CustomField({ control, measure, example }: { control: MetricControl; measure: CustomMeasure; example: boolean }) {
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
          <FormLabel className={LABEL_CLASS}>{keepCase(`${measure.name}${measure.unit ? ` (${measure.unit})` : ''}`)}</FormLabel>
          <FormControl>
            <Input
              type="number"
              inputMode="decimal"
              step="any"
              placeholder={example ? ((lo + hi) / 2).toFixed(decimals) : ''}
              className={NUMBER_INPUT_CLASS}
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
          <FormLabel className={LABEL_CLASS}>{keepCase(label)}</FormLabel>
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
export function MetricFields({ control, examples = true, selected }: {
  control: MetricControl;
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
  const vitals = (['bloodPressure', 'pulse', 'spo2'] as const).some((m) => measures.includes(m));
  // Las propias activas, y dónde sale cada una: los análisis van en su bloque.
  const { custom } = useCustomMeasures();
  const own = custom.filter((m) => !m.archived && measures.includes(m.key));
  const labExtras = (['ca125', 'hba1c'] as const).filter((key) => measures.includes(key));
  const labOwn = own.filter((m) => m.group === 'lab');
  const otherExtras = EXTRA_KEYS.filter((key) => key !== 'hba1c' && measures.includes(key));
  const otherOwn = own.filter((m) => m.group !== 'lab');
  const weight = measures.includes('weight');

  return (
    <div className="@container">
      <div className="grid grid-cols-1 @3xl:grid-cols-12 gap-6">
        {/* DATOS FISIOLÓGICOS */}
        {vitals && (
        <div className={`${weight ? '@3xl:col-span-8' : '@3xl:col-span-12'} p-5 rounded-xl border border-border bg-muted/30`}>
          <div className="flex items-center gap-2 mb-4 text-foreground font-bold border-b border-border pb-2">
            <Heart size={18} /> {t('Form.physiologicalData')}
          </div>

          <div className="grid grid-cols-2 @lg:grid-cols-4 @3xl:flex @3xl:flex-row gap-4 pt-2">
            <div className="col-span-2 @lg:col-span-3 @3xl:w-64 @3xl:flex-none">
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
            <div className="@3xl:w-24">
              <ValueField control={control} name="bloodPressure" label={t('Form.bpLabel')} placeholder={example('120/80')} type="text" />
            </div>
            )}
            {measures.includes('pulse') && (
            <div className="@3xl:w-24">
              <ValueField control={control} name="pulse" label={t('Form.pulseLabel')} placeholder={example('80')} />
            </div>
            )}
            {measures.includes('spo2') && (
            <div className="@3xl:w-24">
              <ValueField control={control} name="spo2" label={t('Form.spo2Label')} placeholder={example('98')} />
            </div>
            )}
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
            <div className="flex-1 min-w-[120px]">
              <OptionField
                control={control}
                name="weightLocation"
                label={t('Form.locationLabel')}
                placeholder={t('Form.locationPlaceholder')}
                options={locationOptions}
                renderOption={(opt) => translateOption('LocationOptions', opt)}
              />
            </div>
            <div className="w-24 shrink-0">
              <ValueField control={control} name="weight" label={t('Form.kgLabel')} placeholder={example('75.5')} />
            </div>
          </div>
        </div>

        )}

        {/* MEDIDAS DE SERIE NUEVAS (solo las que lleva el perfil) */}
        {(otherExtras.length > 0 || otherOwn.length > 0) && (
          <div className="@3xl:col-span-12 p-5 rounded-xl border border-border bg-muted/30">
            <div className="flex flex-wrap gap-4 [&>*]:w-40">
              {otherOwn.map((m) => <CustomField key={m.key} control={control} measure={m} example={examples} />)}
              {otherExtras.map((key) => (
                <ValueField
                  key={key}
                  control={control}
                  name={key}
                  label={`${measureName(key)} (${EXTRA_MEASURES[key].unit})`}
                  placeholder={example(exampleValue(key))}
                  readWith={key === 'glucose' || key === 'temperature' ? key : undefined}
                />
              ))}
            </div>
          </div>
        )}

        {/* ANÁLISIS: lo que sale de una analítica de sangre u orina */}
        {(labExtras.length > 0 || labOwn.length > 0) && (
          <div className="@3xl:col-span-12 p-5 rounded-xl border border-border bg-muted/30">
            <div className="flex items-center gap-2 mb-4 text-foreground font-bold border-b border-border pb-2">
              <TestTube size={18} /> {t('Form.labData')}
            </div>
            <div className="flex flex-wrap gap-4 [&>*]:w-40">
              {measures.includes('ca125') && (
                <ValueField control={control} name="ca125" label={t('Form.ca125Label')} placeholder={example('35.5')} />
              )}
              {measures.includes('hba1c') && (
                <ValueField
                  control={control}
                  name="hba1c"
                  label={`${measureName('hba1c')} (${EXTRA_MEASURES.hba1c.unit})`}
                  placeholder={example(exampleValue('hba1c'))}
                />
              )}
              {labOwn.map((m) => <CustomField key={m.key} control={control} measure={m} example={examples} />)}
            </div>
          </div>
        )}

        {/* NOTAS */}
        <div className="@3xl:col-span-12">
          <FormField
            control={control}
            name="notes"
            render={({ field }) => (
              <FormItem>
                <FormLabel className="text-sm font-medium text-foreground">{t('Form.notes')}</FormLabel>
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
