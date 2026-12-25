'use client';

import { Button } from '@/components/ui/button';

/** Botón solo con icono; el nombre va en aria-label y title (se ve al pasar el ratón). */
export function IconAction({
  label,
  destructive = false,
  onClick,
  children,
}: {
  label: string;
  destructive?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <Button
      type="button"
      variant={destructive ? 'outline' : 'default'}
      size="icon"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={destructive ? 'text-destructive hover:text-destructive' : undefined}
    >
      {children}
    </Button>
  );
}
