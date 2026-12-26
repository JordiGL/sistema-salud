'use client';

import { useEffect, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Activity, ChevronDown, Droplet, Droplets, Dumbbell, Flame, Heart, Loader2, Percent, Ruler, Scale, TestTube, Thermometer, Waves } from 'lucide-react';
import { toast } from 'sonner';
import { measuresApi } from '@/lib/api';
import { ALL_MEASURES, type BuiltInMeasure, type ProfileMeasure } from '@/lib/measures';
import { customMeasuresApi } from '@/lib/api';
import { inLocale, type CustomMeasure } from '@/lib/custom-measures';
import { useMeasureName } from '@/hooks/useMeasureName';
import { useSetMeasures } from '@/components/measures-provider';
import { useCurrentProfile } from '@/components/profiles/profile-context';
import type { Profile } from '@/types/profile';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Collapse } from '@/components/ui/collapse';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

/** El icono de cada medida de serie; las propias usan `Ruler`. */
export const ICONS: Record<BuiltInMeasure, typeof Heart> = {
  glucose: Droplet,
  hba1c: Percent,
  temperature: Thermometer,
  bodyFat: Scale,
  muscleMass: Dumbbell,
  bodyWater: Waves,
  basalMetabolism: Flame,
  bloodPressure: Activity,
  pulse: Heart,
  spo2: Droplets,
  ca125: TestTube,
  weight: Scale,
};

/** Ventana «Medidas de …» (solo el propietario): un interruptor por medida, que se guarda al momento. */
export function MeasuresDialog({ profile, onClose }: { profile: Profile | null; onClose: () => void }) {
  const t = useTranslations('Family');
  const locale = useLocale();
  const openProfileId = useCurrentProfile()?.id;
  const setOpenMeasures = useSetMeasures();
  const builtInName = useMeasureName();
  // Las propias de ese perfil (puede no ser el que está abierto).
  const [own, setOwn] = useState<{ profileId: string; list: CustomMeasure[] } | null>(null);
  const ownList = profile && own?.profileId === profile.id ? inLocale(own.list.filter((m) => !m.archived), locale) : [];
  const measureName = (measure: ProfileMeasure) => ownList.find((m) => m.key === measure)?.name ?? builtInName(measure);
  // Con el perfil al que pertenecen, para no enseñar las de otro mientras cargan.
  // `main` son las que estaban activas al abrir: así ninguna fila salta de sitio al tocar su interruptor.
  const [loaded, setLoaded] = useState<{ profileId: string; measures: ProfileMeasure[]; main: ProfileMeasure[] } | null>(null);
  const current = profile && loaded?.profileId === profile.id ? loaded : null;
  const measures = current?.measures ?? null;
  const setMeasures = (next: ProfileMeasure[]) => setLoaded((value) => value && { ...value, measures: next });
  const [showOthers, setShowOthers] = useState(false);
  // Al volver a abrir: plegado y con las activas de ahora arriba, antes de pintar.
  const [seen, setSeen] = useState(profile);
  if (profile !== seen) {
    setSeen(profile);
    if (profile) {
      setShowOthers(false);
      setLoaded((value) => value && { ...value, main: value.measures });
    }
  }

  useEffect(() => {
    if (!profile) return;
    measuresApi
      .get(profile.id)
      .then((list) => setLoaded({ profileId: profile.id, measures: list, main: list }))
      .catch(() => toast.error(t('error')));
    customMeasuresApi
      .list(profile.id)
      .then((list) => setOwn({ profileId: profile.id, list }))
      .catch(() => undefined);
  }, [profile, t]);

  async function toggle(measure: ProfileMeasure) {
    if (!profile || !measures) return;
    const next = measures.includes(measure) ? measures.filter((m) => m !== measure) : [...measures, measure];
    if (next.length === 0) {
      toast.error(t('measuresAtLeastOne'));
      return;
    }
    const previous = measures;
    setMeasures(next);
    try {
      const saved = await measuresApi.update(profile.id, next);
      setMeasures(saved);
      // Para que la pantalla principal muestre ya solo estas.
      if (profile.id === openProfileId) setOpenMeasures(saved);
    } catch {
      setMeasures(previous);
      toast.error(t('error'));
    }
  }

  const all: ProfileMeasure[] = [...ALL_MEASURES, ...ownList.map((m) => m.key)];
  const main = all.filter((m) => current?.main.includes(m));
  const others = all.filter((m) => !current?.main.includes(m));

  const row = (measure: ProfileMeasure) => {
    const Icon = ICONS[measure as BuiltInMeasure] ?? Ruler;
    const id = `measure-${measure}`;
    return (
      <li key={measure} className="flex items-center gap-3 px-4 py-3">
        <Icon size={18} className="text-muted-foreground shrink-0" />
        <p id={id} className="flex-1 min-w-0 text-sm font-medium">
          {measureName(measure)}
        </p>
        <Switch checked={!!measures?.includes(measure)} onCheckedChange={() => toggle(measure)} aria-labelledby={id} />
      </li>
    );
  };

  return (
    <Dialog open={profile !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent aria-describedby={undefined} className="max-w-md p-0 gap-0 flex max-h-[calc(100dvh-2rem)] flex-col overflow-hidden">
        {profile && (
          <>
            <DialogHeader className="p-4 border-b border-border text-left">
              <DialogTitle>{t('measuresOf', { name: profile.name })}</DialogTitle>
            </DialogHeader>
            <div className="min-h-0 overflow-y-auto overscroll-contain">
              {measures === null ? (
                <Loader2 className="m-4 animate-spin text-muted-foreground" />
              ) : (
                <>
                  <ul className="divide-y divide-border">{main.map(row)}</ul>
                  {others.length > 0 && (
                    <div className="border-y border-border">
                      <button
                        type="button"
                        aria-expanded={showOthers}
                        onClick={() => setShowOthers((v) => !v)}
                        className="flex w-full items-center justify-between gap-3 bg-muted/40 px-4 py-3 text-sm font-semibold text-muted-foreground hover:bg-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                      >
                        {t('otherMeasures', { count: others.length })}
                        <ChevronDown size={16} aria-hidden className={`shrink-0 transition-transform duration-200 ${showOthers ? 'rotate-180' : ''}`} />
                      </button>
                      <Collapse open={showOthers}>
                        <ul className="divide-y divide-border border-t border-border">{others.map(row)}</ul>
                      </Collapse>
                    </div>
                  )}
                </>
              )}
              <DialogFooter className="p-4">
                <Button type="button" onClick={onClose}>
                  {t('done')}
                </Button>
              </DialogFooter>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
