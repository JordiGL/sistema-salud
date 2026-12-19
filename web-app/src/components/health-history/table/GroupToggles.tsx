'use client';

import { useTranslations } from 'next-intl';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { MeasureGroup } from '@/lib/custom-measures';
import type { ColumnGroup } from '@/lib/history-columns';
import { cn } from '@/lib/utils';
import { BESIDE_DATE } from './RowParts';

/**
 * El botón que despliega o pliega las columnas de un grupo (MEJORAS-27). Ocupa el ancho de
 * todas ellas; al desplazar la tabla, el nombre se queda junto a la fecha.
 */
export function GroupToggle({ group, onToggle }: { group: ColumnGroup; onToggle: (id: MeasureGroup) => void }) {
  const t = useTranslations('OptionLists.measures.groups');
  const Icon = group.open ? ChevronLeft : ChevronRight;
  return (
    <button
      type="button"
      aria-expanded={group.open}
      onClick={() => onToggle(group.id)}
      className={cn(
        'flex min-h-11 w-full cursor-pointer items-center whitespace-nowrap px-4 text-sm font-semibold transition-colors hover:bg-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring',
        group.open ? 'bg-muted text-foreground' : 'text-muted-foreground',
      )}
    >
      <span className={`${BESIDE_DATE} flex items-center gap-1`}>
        {t(group.id)}
        <Icon size={14} aria-hidden />
      </span>
    </button>
  );
}
