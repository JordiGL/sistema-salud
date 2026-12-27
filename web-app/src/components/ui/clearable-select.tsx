'use client';

import { useRef } from 'react';
import { X } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';

/**
 * Desplegable que se puede dejar vacío: sin elegir, su nombre en gris; con algo elegido, una ×
 * para quitarlo (SELECTORES.md). El ancho va en `className`.
 */
export function ClearableSelect({ value, placeholder, label = placeholder, options, clearLabel, onChange, onClear, className, triggerClassName }: {
  /** Vacío = sin elegir. */
  value: string;
  placeholder: string;
  /** Nombre para los lectores de pantalla, si hace falta más que el texto en gris. */
  label?: string;
  options: readonly { value: string; label: string }[];
  clearLabel: string;
  onChange: (value: string) => void;
  onClear: () => void;
  className?: string;
  triggerClassName?: string;
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  const selected = options.find((o) => o.value === value);
  return (
    <div className={cn('relative min-w-0 max-w-full', className)}>
      <Select value={selected ? value : ''} onValueChange={onChange}>
        <SelectTrigger ref={trigger} className={cn(selected && '[&>span]:pr-9 [&>span]:text-left', triggerClassName)} aria-label={selected ? `${label}: ${selected.label}` : label}>
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
        </SelectContent>
      </Select>
      {/* Encima del selector y no dentro: un botón no puede llevar otro. */}
      {selected && (
        <button
          type="button"
          aria-label={clearLabel}
          title={clearLabel}
          onClick={() => {
            onClear();
            // La × desaparece: el foco vuelve al selector.
            trigger.current?.focus();
          }}
          className="absolute inset-y-0 right-8 flex w-9 items-center justify-center rounded-md text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        >
          <X size={16} aria-hidden />
        </button>
      )}
    </div>
  );
}
