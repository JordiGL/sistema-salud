'use client';

import { keepCase } from '@/lib/keep-case';
import { useTranslations } from 'next-intl';
import { useFormState, useWatch, type Control } from 'react-hook-form';
import { Heart, Scale } from 'lucide-react';
import { INPUT_PLACEHOLDER, SELECT_PLACEHOLDER } from './placeholder-style';
import { useMetricManager } from '@/hooks/useMetricManager';
import { useMeasures } from '@/components/measures-provider';
import type { MetricFormInput, MetricFormValues } from '@/lib/schemas';
import type { SelectOption } from '@/lib/options';
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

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
  const values = useWatch({ control, name: ['bloodPressure', 'pulse', 'spo2', 'ca125', 'weight'] });
  if (!('noValues' in errors) || values.some(Boolean)) return null;
  return (
    <p role="alert" className="text-sm font-medium text-metric-alert text-right">
      {t('Validation.noValues')}
    </p>
  );
}

/** Campo de texto corto centrado (tensión, pulso, SpO2, CA125, peso). */
function ValueField({ control, name, label, placeholder, type = 'number' }: {
  control: MetricControl;
  name: 'bloodPressure' | 'pulse' | 'spo2' | 'ca125' | 'weight';
  label: string;
  placeholder: string;
  type?: 'number' | 'text';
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
  options: SelectOption[];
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
              {options.map((opt) => (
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
export function MetricFields({ control, examples = true }: {
  control: MetricControl;
  /** Valores de ejemplo en los campos vacíos; al editar no, para no confundirlos con datos. */
  examples?: boolean;
}) {
  const t = useTranslations();
  const { contextOptions, locationOptions, translateOption } = useMetricManager();
  const example = (value: string) => (examples ? value : '');
  // Solo las medidas que lleva el perfil; si falta un bloque, el otro ocupa toda la fila.
  const measures = useMeasures();
  const vitals = (['bloodPressure', 'pulse', 'spo2', 'ca125'] as const).some((m) => measures.includes(m));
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
            <div className="col-span-2 @lg:col-span-3 @3xl:flex-1 @3xl:min-w-[150px]">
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
            {measures.includes('ca125') && (
            <div className="@3xl:w-24">
              <ValueField control={control} name="ca125" label={t('Form.ca125Label')} placeholder={example('35.5')} />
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
