import { cn } from '@/lib/utils';

export interface SegmentedOption<T extends string> {
  value: T;
  label: React.ReactNode;
  /** Nombre de la opción cuando solo lleva un icono. */
  title?: string;
}

/**
 * Selector de una opción entre pocas: un grupo de botones (`aria-pressed`) en columnas
 * iguales, con un indicador que se desliza hasta la elegida. Ver MEJORAS-19.
 */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  variant = 'segment',
  className,
  optionClassName,
  indicatorClassName,
}: {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Nombre del grupo para los lectores de pantalla. */
  label: string;
  /** `segment`: la elegida va sobre fondo claro; `primary`: en el color de acción. */
  variant?: 'segment' | 'primary';
  className?: string;
  optionClassName?: string;
  indicatorClassName?: string;
}) {
  const selected = options.findIndex((option) => option.value === value);
  return (
    <div role="group" aria-label={label} className={cn('rounded-lg border border-border bg-muted p-1', className)}>
      <div className="relative grid auto-cols-fr grid-flow-col">
        {selected >= 0 && (
          <span
            aria-hidden
            data-testid="segmented-indicator"
            className={cn(
              'absolute inset-y-0 left-0 rounded-md shadow-sm transition-transform duration-200 ease-out',
              variant === 'primary' ? 'bg-primary' : 'bg-segment ring-1 ring-black/5 dark:ring-white/10',
              indicatorClassName,
            )}
            style={{ width: `${100 / options.length}%`, transform: `translateX(${selected * 100}%)` }}
          />
        )}
        {options.map((option, index) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={index === selected}
            aria-label={option.title && typeof option.label === 'string' ? `${option.label}, ${option.title}` : option.title}
            title={option.title}
            onClick={() => onChange(option.value)}
            className={cn(
              'relative inline-flex h-8 items-center justify-center gap-1.5 whitespace-nowrap rounded-md px-3 text-xs font-medium transition-[color,scale] duration-150 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              index === selected
                ? variant === 'primary'
                  ? 'text-primary-foreground'
                  : 'text-foreground'
                : 'text-muted-foreground hover:text-foreground',
              optionClassName,
            )}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}
