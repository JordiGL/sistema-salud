import { Check, Copy } from 'lucide-react';
import { Button } from '@/components/ui/button';

/** Copiar, dentro de una ventana: con `done`, ya copiado (lo dice y enseña una marca). */
export function CopyButton({ label, done, autoFocus, onClick }: { label: string; done: string | null; autoFocus?: boolean; onClick: () => void }) {
  return (
    <>
      <Button
        variant="outline"
        size="icon"
        className="shrink-0"
        type="button"
        autoFocus={autoFocus}
        aria-label={label}
        title={label}
        onClick={onClick}
      >
        {done ? <Check size={18} aria-hidden /> : <Copy size={18} aria-hidden />}
      </Button>
      <span role="status" className="sr-only">{done}</span>
    </>
  );
}

/** Recuadro con lo que se copia y su botón. Ver BLOQUES.md. */
export function CopyBox({ children }: { children: React.ReactNode }) {
  return <div className="flex items-center gap-3 rounded-lg border border-border bg-background py-2 pl-3 pr-2">{children}</div>;
}

/** El código en grande con su botón de copiar y, encima, una nota si hace falta: una fila de `SettingsRows`. */
export function CodeRow({ code, note, testId, children }: { code: string; note?: string; testId: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2 px-4 py-3">
      {note && <p className="text-sm text-muted-foreground">{note}</p>}
      <CopyBox>
        {/* La contraseña de la red es más larga que un código: en el móvil, más pequeña para que quepa entera. */}
        <p className={`min-w-0 flex-1 font-mono font-semibold tracking-wider ${code.length > 9 ? 'text-xl sm:text-2xl' : 'text-3xl'}`} data-testid={testId}>{code}</p>
        {children}
      </CopyBox>
    </div>
  );
}
