'use client';

import { useTranslations } from 'next-intl';
import { ChevronDown } from 'lucide-react';

/** Botón "Mostrar más" al final del historial. No se muestra si no queda nada. */
export function ShowMoreButton({ remaining, onClick }: { remaining: number; onClick: () => void }) {
  const t = useTranslations('Dashboard');
  if (remaining <= 0) return null;
  return (
    <div className="flex justify-center p-3 border-t border-border">
      <button
        type="button"
        onClick={onClick}
        className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
      >
        <ChevronDown size={16} />
        {t('showMore', { count: remaining })}
      </button>
    </div>
  );
}
