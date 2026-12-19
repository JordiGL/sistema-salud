'use client';

import { useEffect, useRef, type ReactNode } from 'react';

/**
 * La barra para mover la tabla de lado, siempre a la vista (en el ordenador): pegada al
 * borde de abajo de la pantalla mientras quede tabla por debajo, y en su sitio al llegar
 * al final. Sustituye a la de la propia tabla, que solo se ve al final. Ningún
 * antecesor puede tener `overflow: hidden`, o no se pega (usar `overflow-clip`).
 * También mide la columna de la fecha, para lo que se queda a su lado (`BESIDE_DATE`).
 */
export function StickyScrollbar({ children }: { children: ReactNode }) {
  const content = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const spacer = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const region = content.current?.querySelector<HTMLElement>('[role="region"]');
    const table = region?.firstElementChild;
    const track = bar.current;
    if (!region || !table || !track || typeof ResizeObserver === 'undefined') return;

    const measure = () => {
      spacer.current!.style.width = `${region.scrollWidth}px`;
      track.hidden = region.scrollWidth <= region.clientWidth;
      track.scrollLeft = region.scrollLeft;
      region.style.setProperty('--date-col', `${table.querySelector('th')?.offsetWidth ?? 0}px`);
    };
    // Cada una sigue a la otra; si ya coinciden, no se toca (no hay ida y vuelta).
    const follow = (from: HTMLElement, to: HTMLElement) => () => {
      if (Math.abs(to.scrollLeft - from.scrollLeft) > 1) to.scrollLeft = from.scrollLeft;
    };
    const fromRegion = follow(region, track);
    const fromTrack = follow(track, region);
    const observer = new ResizeObserver(measure);
    observer.observe(region);
    observer.observe(table);
    region.addEventListener('scroll', fromRegion, { passive: true });
    track.addEventListener('scroll', fromTrack, { passive: true });
    measure();
    return () => {
      observer.disconnect();
      region.removeEventListener('scroll', fromRegion);
      track.removeEventListener('scroll', fromTrack);
    };
  }, []);

  return (
    <>
      <div ref={content} className="md:[&_[role=region]]:[scrollbar-width:none]">
        {children}
      </div>
      {/* Solo para el ratón: con el teclado, la tabla ya se mueve con las flechas. */}
      <div ref={bar} hidden aria-hidden tabIndex={-1} data-testid="table-scrollbar" className="sticky bottom-0 z-10 overflow-x-auto bg-card max-md:!hidden">
        <div ref={spacer} className="h-px" />
      </div>
    </>
  );
}
