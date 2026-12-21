'use client';

/**
 * Interruptor (sí/no): rectangular, con las esquinas suaves y el pomo cuadrado. Mide 32×20 px,
 * pero su zona de toque es mayor (8 px arriba y abajo, 4 a los lados). El nombre accesible se da
 * con aria-label o aria-labelledby.
 */
export function Switch({
  checked,
  onCheckedChange,
  disabled,
  ...aria
}: {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  'aria-label'?: string;
  'aria-labelledby'?: string;
  'aria-describedby'?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onCheckedChange(!checked)}
      {...aria}
      className={`relative inline-flex h-5 w-8 shrink-0 items-center rounded-[3px] transition-colors before:absolute before:-inset-x-1 before:-inset-y-2 before:content-[''] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${
        checked ? 'bg-primary' : 'bg-muted-foreground/30'
      }`}
    >
      <span
        className={`inline-block h-4 w-3.5 rounded-sm bg-white shadow transition-transform ${checked ? 'translate-x-4' : 'translate-x-0.5'}`}
      />
    </button>
  );
}
