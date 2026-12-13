import { cn } from '@/lib/utils';

/**
 * Despliega y pliega su contenido animando la altura, solo con CSS (`grid-template-rows`).
 * El contenido sigue montado (no se pierde lo escrito); plegado no se ve, no recibe el foco
 * ni lo leen los lectores de pantalla.
 */
export function Collapse({ open, children }: { open: boolean; children: React.ReactNode }) {
  return (
    <div
      inert={!open}
      className={cn(
        'grid transition-[grid-template-rows,visibility] duration-200',
        // `visibility` cambia al final de plegar y al principio de desplegar.
        open ? 'visible grid-rows-[1fr] ease-out' : 'invisible grid-rows-[0fr] ease-in',
      )}
    >
      {/* Sin relleno ni borde aquí: plegado tiene que medir cero. */}
      <div className="min-h-0 min-w-0 overflow-hidden">{children}</div>
    </div>
  );
}
