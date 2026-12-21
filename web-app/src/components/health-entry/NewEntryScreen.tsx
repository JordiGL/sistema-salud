'use client';

import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { useTranslations } from 'next-intl';
import { Activity, Calendar, ChevronDown, Ruler, Droplets, FileText, Heart, Plus, Scale, TestTube, type LucideIcon } from 'lucide-react';
import { useMeasures } from '@/components/measures-provider';
import { useCurrentProfile, useProfiles } from '@/components/profiles/profile-context';
import { EXTRA_ICONS } from '@/components/extra-measure-icons';
import { useMeasureName } from '@/hooks/useMeasureName';
import type { ProfileMeasure } from '@/lib/measures';
import type { DataChange } from '@/types/metrics';
import type { LabReport } from '@/lib/lab/parse';
import { Collapse } from '@/components/ui/collapse';
import { MetricEntryForm } from './MetricEntryForm';
import { EventEntryForm } from './EventEntryForm';
import { PickLabPdf } from '@/components/lab-import/PickLabPdf';

// Con su catálogo de pruebas: solo se descarga al subir un análisis.
const LabReview = dynamic(() => import('@/components/lab-import/LabReview').then((m) => m.LabReview), { ssr: false });

type Choice = ProfileMeasure;

const ICONS: Partial<Record<Choice, LucideIcon>> = {
  bloodPressure: Activity,
  pulse: Heart,
  spo2: Droplets,
  ca125: TestTube,
  weight: Scale,
  ...EXTRA_ICONS,
};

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
 * Pantalla «Nuevo registro»: primero se elige qué se apunta (una o varias medidas, y/o un
 * evento) y solo salen los campos de lo elegido. Fecha, contexto, lugar y notas, debajo.
 * También se puede subir el PDF de un análisis, que se repasa en su propia pantalla.
 */
export function NewEntryScreen({ onSaved, onDirtyChange }: {
  onSaved: (...changes: (DataChange | undefined)[]) => void;
  /** Hay un análisis a medio repasar que se perdería al salir. */
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const t = useTranslations('NewEntry');
  const tLab = useTranslations('LabImport');
  const measures = useMeasures();
  const measureName = useMeasureName();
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
      localStorage.setItem(storageKey(profileId), JSON.stringify(next));
    } catch {
      // Sin almacenamiento, no se recuerda.
    }
  };

  const selectedMeasures = measures.filter((m) => chosen.includes(m));
  const label = (choice: Choice) => measureName(choice);
  const [measuresOpen, setMeasuresOpen] = useState(true);
  const [eventOpen, setEventOpen] = useState(false);
  const [labOpen, setLabOpen] = useState(false);
  const [report, setReport] = useState<LabReport | null>(null);

  return (
    <>
    {report && <LabReview report={report} onClose={() => setReport(null)} onSaved={onSaved} onDirtyChange={onDirtyChange} />}
    {/* Escondido y no quitado: al volver del repaso sigue lo que se hubiera escrito. */}
    <div hidden={report !== null} className="animate-in fade-in space-y-4 duration-200">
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
          <div className="space-y-3">
            <div>
              <h2 id="new-entry-what" className="font-semibold">{t('what')}</h2>
              <p className="text-sm text-muted-foreground">{t('whatHint')}</p>
            </div>
            <div role="group" aria-labelledby="new-entry-what" className="flex flex-wrap gap-2">
              {measures.map((choice) => {
                const Icon = ICONS[choice] ?? Ruler;
                const on = chosen.includes(choice);
                return (
                  <button
                    key={choice}
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggle(choice)}
                    className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium shadow-sm transition-[color,background-color,scale] duration-150 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                      on
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-border bg-card text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    <Icon size={16} aria-hidden /> {label(choice)}
                  </button>
                );
              })}
            </div>
          </div>
          {selectedMeasures.length > 0 ? (
            <MetricEntryForm selected={selectedMeasures} onSuccess={onSaved} />
          ) : (
            <p className="text-sm text-muted-foreground">{t('nothing')}</p>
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

      <Section
        id="new-entry-lab"
        icon={<FileText size={18} aria-hidden />}
        title={tLab('section')}
        open={labOpen}
        onToggle={() => setLabOpen(!labOpen)}
      >
        <PickLabPdf onRead={setReport} />
      </Section>
    </div>
    </>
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
