'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Activity, Droplets, Heart, Loader2, Scale, TestTube } from 'lucide-react';
import { toast } from 'sonner';
import { measuresApi } from '@/lib/api';
import { MEASURES, type Measure } from '@/lib/measures';
import type { Profile } from '@/types/profile';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

const ICONS: Record<Measure, typeof Heart> = {
  bloodPressure: Activity,
  pulse: Heart,
  spo2: Droplets,
  ca125: TestTube,
  weight: Scale,
};

/** Ventana «Medidas de …» (solo el propietario): un interruptor por medida, que se guarda al momento. */
export function MeasuresDialog({ profile, onClose }: { profile: Profile | null; onClose: () => void }) {
  const t = useTranslations('Family');
  const router = useRouter();
  // Con el perfil al que pertenecen, para no enseñar las de otro mientras cargan.
  const [loaded, setLoaded] = useState<{ profileId: string; measures: Measure[] } | null>(null);
  const measures = profile && loaded?.profileId === profile.id ? loaded.measures : null;
  const setMeasures = (next: Measure[]) => profile && setLoaded({ profileId: profile.id, measures: next });

  useEffect(() => {
    if (!profile) return;
    measuresApi
      .get(profile.id)
      .then((list) => setLoaded({ profileId: profile.id, measures: list }))
      .catch(() => toast.error(t('error')));
  }, [profile, t]);

  async function toggle(measure: Measure) {
    if (!profile || !measures) return;
    const next = measures.includes(measure) ? measures.filter((m) => m !== measure) : [...measures, measure];
    if (next.length === 0) {
      toast.error(t('measuresAtLeastOne'));
      return;
    }
    const previous = measures;
    setMeasures(next);
    try {
      setMeasures(await measuresApi.update(profile.id, next));
      // Para que la pantalla principal muestre ya solo estas.
      router.refresh();
    } catch {
      setMeasures(previous);
      toast.error(t('error'));
    }
  }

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
                <ul className="divide-y divide-border">
                  {MEASURES.map((measure) => {
                    const Icon = ICONS[measure];
                    const id = `measure-${measure}`;
                    return (
                      <li key={measure} className="flex items-center gap-3 px-4 py-3">
                        <Icon size={18} className="text-muted-foreground shrink-0" />
                        <p id={id} className="flex-1 min-w-0 text-sm font-medium">
                          {t(`measureNames.${measure}`)}
                        </p>
                        <Switch
                          checked={measures.includes(measure)}
                          onCheckedChange={() => toggle(measure)}
                          aria-labelledby={id}
                        />
                      </li>
                    );
                  })}
                </ul>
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
