import { cn } from '@/lib/utils';

/** La forma de todas las etiquetas y contadores (ver BADGES.md). */
const SHAPE = 'inline-flex w-fit items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-bold';

const TONES = {
  /** Contadores. */
  primary: 'border-primary/20 bg-primary/10',
  /** Datos que acompañan: contexto, lugar, tipo de evento. */
  neutral: 'border-border bg-muted text-muted-foreground',
};

export function Badge({ tone = 'neutral', className, ...props }: React.ComponentProps<'span'> & { tone?: keyof typeof TONES }) {
  return <span className={cn(SHAPE, TONES[tone], className)} {...props} />;
}
