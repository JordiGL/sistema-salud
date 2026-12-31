'use client';

import { useState } from 'react';
import * as Popover from '@radix-ui/react-popover';
import { useTranslations } from 'next-intl';
import { Check, ChevronDown, ListPlus, Plus } from 'lucide-react';
import { useCustomMeasures } from '@/components/custom-measures-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Collapse } from '@/components/ui/collapse';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { useIsMobile } from '@/hooks/useMediaQuery';
import { useMeasureName } from '@/hooks/useMeasureName';
import { groupOf, MEASURE_GROUPS, type MeasureGroup } from '@/lib/custom-measures';
import type { ProfileMeasure } from '@/lib/measures';

/** Con pocas medidas salen todas a la vista; con más, buscador y grupos plegados. */
const SHORT_LIST = 10;

const plain = (text: string) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

function Options({ available, selected, onToggle, row }: {
  available: readonly ProfileMeasure[];
  selected: readonly ProfileMeasure[];
  onToggle: (measure: ProfileMeasure) => void;
  /** Alto de cada fila: más para el dedo. */
  row: string;
}) {
  const t = useTranslations('NewEntry');
  const groupName = useTranslations('OptionLists.measures.groups');
  const measureName = useMeasureName();
  const { custom } = useCustomMeasures();
  const [query, setQuery] = useState('');
  const [toggled, setToggled] = useState<Partial<Record<MeasureGroup, boolean>>>({});
  const long = available.length > SHORT_LIST;
  const found = available.filter((m) => plain(measureName(m)).includes(plain(query.trim())));
  const groups = MEASURE_GROUPS.map((id) => ({
    id,
    total: available.filter((m) => groupOf(m, custom) === id).length,
    measures: found.filter((m) => groupOf(m, custom) === id),
  })).filter((g) => g.measures.length > 0);

  return (
    <div className="space-y-2">
      {long && (
        <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('search')} aria-label={t('search')} className="bg-background" />
      )}
      {groups.map(({ id, total, measures }) => {
        // Buscando, todo abierto.
        const open = query.trim() !== '' || (toggled[id] ?? (!long || id === groups[0].id));
        const marked = measures.filter((m) => selected.includes(m)).length;
        return (
          <div key={id} role="group" aria-label={groupName(id)} className="overflow-hidden rounded-lg border border-border bg-muted/30">
            <button
              type="button"
              aria-expanded={open}
              onClick={() => setToggled((value) => ({ ...value, [id]: !open }))}
              className={`flex w-full ${row} items-center gap-2 px-3 text-left text-xs font-semibold text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring`}
            >
              <span className="flex-1">{groupName(id)}</span>
              <Badge tone="count">{marked ? `${marked}/${total}` : total}</Badge>
              <ChevronDown size={16} aria-hidden className={`transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
            </button>
            <Collapse open={open}>
              <div className="border-t border-border p-1">
                {measures.map((measure) => {
                  const on = selected.includes(measure);
                  return (
                    <label key={measure} className={`flex ${row} cursor-pointer items-center justify-between gap-2 rounded-md px-2 text-sm font-medium hover:bg-hover has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring ${on ? '' : 'text-muted-foreground'}`}>
                      {measureName(measure)}
                      <input type="checkbox" className="sr-only" checked={on} onChange={() => onToggle(measure)} />
                      {on && <Check size={16} aria-hidden className="shrink-0 text-metric-stable" />}
                    </label>
                  );
                })}
              </div>
            </Collapse>
          </div>
        );
      })}
    </div>
  );
}

/** En pantallas anchas la lista va en su propio bloque, junto al formulario, siempre a la vista. */
export function MeasurePanel(props: {
  available: readonly ProfileMeasure[];
  selected: readonly ProfileMeasure[];
  onToggle: (measure: ProfileMeasure) => void;
}) {
  const t = useTranslations('NewEntry');
  return (
    <section aria-labelledby="new-entry-add" className="sticky top-4 overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
      <h2 id="new-entry-add" className="flex items-center gap-2 border-b border-border bg-muted/50 p-4 font-semibold text-foreground">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <ListPlus size={18} aria-hidden />
        </span>
        {t('add')}
      </h2>
      <div className="max-h-[calc(100dvh-8rem)] overflow-y-auto overscroll-contain p-3">
        <Options {...props} row="min-h-9" />
      </div>
    </section>
  );
}

/**
 * Botón «Añadir medida»: en el ordenador abre una lista flotante, que no empuja el contenido
 * (hacia arriba si cabe); en el móvil, una hoja desde abajo
 * (MODALES.md). Se marcan las que se quieran.
 */
export function MeasurePicker({ available, selected, onToggle }: {
  available: readonly ProfileMeasure[];
  selected: readonly ProfileMeasure[];
  onToggle: (measure: ProfileMeasure) => void;
}) {
  const t = useTranslations('NewEntry');
  const [open, setOpen] = useState(false);
  const isMobile = useIsMobile();
  const options = (row: string) => <Options available={available} selected={selected} onToggle={onToggle} row={row} />;
  const trigger = (
    <Button type="button" variant="outline" className="gap-1.5">
      <Plus size={16} aria-hidden /> {t('add')}
    </Button>
  );

  return (
    <div className="flex flex-col items-end">
      {isMobile ? (
        <Button type="button" variant="outline" className="gap-1.5" aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen(true)}>
          <Plus size={16} aria-hidden /> {t('add')}
        </Button>
      ) : (
        // `modal`: dentro de la ventana de editar, si no, la rueda no desplazaría la lista.
        <Popover.Root open={open} onOpenChange={setOpen} modal>
          <Popover.Trigger asChild>{trigger}</Popover.Trigger>
          <Popover.Portal>
            <Popover.Content
              side="top"
              align="end"
              sideOffset={8}
              collisionPadding={12}
              aria-label={t('add')}
              className="z-50 max-h-[min(var(--radix-popover-content-available-height),26rem)] w-72 overflow-y-auto overscroll-contain rounded-lg border border-border bg-popover p-2 text-popover-foreground shadow-lg animate-in fade-in duration-200"
            >
              {options('min-h-9')}
            </Popover.Content>
          </Popover.Portal>
        </Popover.Root>
      )}
      {isMobile && (
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetContent side="bottom" aria-describedby={undefined} className="flex max-h-[92dvh] flex-col gap-0 rounded-t-2xl bg-card p-0">
            <SheetHeader className="border-b border-border p-4 text-left">
              <SheetTitle>{t('add')}</SheetTitle>
            </SheetHeader>
            <div className="min-h-0 overflow-y-auto overscroll-contain p-3">{options('min-h-11')}</div>
            <div className="flex shrink-0 justify-end border-t border-border p-3 pb-4">
              <Button type="button" onClick={() => setOpen(false)}>
                {t('done')}
              </Button>
            </div>
          </SheetContent>
        </Sheet>
      )}
    </div>
  );
}
