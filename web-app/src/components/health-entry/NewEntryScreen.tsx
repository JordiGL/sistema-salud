'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Calendar, ChevronDown, Plus } from 'lucide-react';
import { useMeasures } from '@/components/measures-provider';
import { useCurrentProfile, useProfiles } from '@/components/profiles/profile-context';
import { useCustomMeasures } from '@/components/custom-measures-provider';
import { groupOf, isCustomKey } from '@/lib/custom-measures';
import type { ProfileMeasure } from '@/lib/measures';
import type { DataChange } from '@/types/metrics';
import { Collapse } from '@/components/ui/collapse';
import { MetricEntryForm } from './MetricEntryForm';
import { EventEntryForm } from './EventEntryForm';
import { MeasurePanel, MeasurePicker } from './MeasurePicker';
import { useMediaQuery } from '@/hooks/useMediaQuery';

type Choice = ProfileMeasure;

const storageKey = (profileId?: string) => `vitalai:new-entry:${profileId ?? ''}`;

/** Lo que se apuntó la última vez en este dispositivo, o tensión y pulso por defecto. */
function initialChoice(profileId: string | undefined, available: readonly Choice[]): Choice[] {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey(profileId)) ?? 'null') as unknown;
    if (Array.isArray(saved)) {
      const kept = saved.filter((c): c is Choice => available.includes(c as Choice));
      if (kept.length) return kept;
    }
  } catch {
    // Sin almacenamiento: se usa lo de por defecto.
  }
  const usual = (['bloodPressure', 'pulse'] as const).filter((m) => available.includes(m));
  return usual.length ? usual : available.slice(0, 1);
}

/**
 * Pantalla «Nuevo registro»: salen los campos de lo que se apuntó la última vez, y el resto se
 * añade con «Añadir medida». Debajo, el evento.
 */
export function NewEntryScreen({ onSaved }: { onSaved: (change?: DataChange) => void }) {
  const t = useTranslations('NewEntry');
  const measures = useMeasures();
  const { custom } = useCustomMeasures();
  const profile = useCurrentProfile();
  const profileId = profile?.id;
  const several = useProfiles().length > 1;
  const available: Choice[] = [...measures];
  const [chosen, setChosen] = useState<Choice[]>(() => available.slice(0, 1));

  // El localStorage no existe al pintar en el servidor: se lee ya en el navegador.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setChosen(initialChoice(profileId, available));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profileId, measures.join(',')]);

  const toggle = (choice: Choice) => {
    const next = chosen.includes(choice) ? chosen.filter((c) => c !== choice) : [...chosen, choice];
    setChosen(next);
    try {
      // Los análisis propios no se recuerdan: tras apuntar una analítica saldrían todos.
      const usual = next.filter((m) => !(isCustomKey(m) && groupOf(m, custom) === 'lab'));
      localStorage.setItem(storageKey(profileId), JSON.stringify(usual));
    } catch {
      // Sin almacenamiento, no se recuerda.
    }
  };

  const selectedMeasures = measures.filter((m) => chosen.includes(m));
  // En pantallas anchas la lista va al lado; si no, tras un botón.
  const wide = useMediaQuery('(min-width: 1280px)');
  const list = { available: measures, selected: chosen, onToggle: toggle };
  const picker = wide ? undefined : <MeasurePicker {...list} />;
  const [measuresOpen, setMeasuresOpen] = useState(true);
  const [eventOpen, setEventOpen] = useState(false);

  return (
    <div className={`animate-in fade-in duration-200 ${wide ? 'grid grid-cols-[minmax(0,1fr)_18rem] items-start gap-4' : ''}`}>
      <div className="space-y-4">
      <Section
        id="new-entry-measures"
        icon={<Plus size={18} aria-hidden />}
        title={
          <>
            {t('measures')}
            {/* Con varios perfiles, en cuál se va a apuntar. */}
            {several && profile && <span className="font-normal text-muted-foreground"> · {profile.name}</span>}
          </>
        }
        open={measuresOpen}
        onToggle={() => setMeasuresOpen(!measuresOpen)}
      >
        <div className="space-y-6 p-6">
          {selectedMeasures.length > 0 ? (
            <MetricEntryForm selected={selectedMeasures} onSuccess={onSaved} onRemove={toggle} actions={picker} />
          ) : (
            <>
              <p className="text-sm text-muted-foreground">{t('nothing')}</p>
              {picker}
            </>
          )}
        </div>
      </Section>

      <Section
        id="new-entry-event"
        icon={<Calendar size={18} aria-hidden />}
        title={t('event')}
        open={eventOpen}
        onToggle={() => setEventOpen(!eventOpen)}
      >
        <div className="p-6">
          <EventEntryForm onSuccess={onSaved} />
        </div>
      </Section>
      </div>
      {wide && <MeasurePanel {...list} />}
    </div>
  );
}

/** Tarjeta plegable: cabecera con icono y título, y el contenido debajo (como el resto de la app). */
function Section({ id, icon, title, open, onToggle, children }: {
  id: string;
  icon: React.ReactNode;
  title: React.ReactNode;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={onToggle}
        className={`flex w-full select-none items-center gap-2 p-4 text-left font-semibold text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
          open ? 'border-b border-border bg-muted/50' : 'bg-card'
        }`}
      >
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">{icon}</span>
        <span className="min-w-0 flex-1 truncate">{title}</span>
        <ChevronDown size={20} aria-hidden className={`text-muted-foreground transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
      </button>
      <div id={id}>
        <Collapse open={open}>{children}</Collapse>
      </div>
    </section>
  );
}
