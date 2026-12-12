'use client';

import { useTranslations } from 'next-intl';
import { Check } from 'lucide-react';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { useCurrentProfile, useProfiles } from './profile-context';
import { useSwitchProfile } from './use-switch-profile';

/** Móvil: hoja desde abajo para elegir de quién son los datos que se ven. */
export function ProfileSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const t = useTranslations();
  const current = useCurrentProfile();
  const profiles = useProfiles();
  const switchProfile = useSwitchProfile();

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="flex max-h-[80dvh] flex-col gap-0 rounded-t-2xl bg-card p-0">
        <div className="px-5 pb-1 pt-5 pr-12">
          <SheetTitle>{t('Profiles.choose')}</SheetTitle>
          <SheetDescription className="sr-only">{t('Profiles.chooseHint')}</SheetDescription>
        </div>
        <ul className="space-y-3 overflow-y-auto p-5 pb-[calc(1.75rem+env(safe-area-inset-bottom))]">
          {profiles.map((profile) => {
            const active = profile.id === current?.id;
            return (
              <li key={profile.id}>
                <button
                  type="button"
                  aria-current={active ? 'true' : undefined}
                  onClick={() => {
                    switchProfile(profile.id);
                    onOpenChange(false);
                  }}
                  className={`flex min-h-16 w-full items-center gap-3 rounded-xl border px-4 py-3 text-left hover:bg-hover ${
                    active ? 'border-primary bg-primary/10' : 'border-border'
                  }`}
                >
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate ${active ? 'font-semibold' : 'font-medium'}`}>{profile.name}</span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">{t(`Family.roles.${profile.role}`)}</span>
                  </span>
                  {active && <Check size={18} className="shrink-0 text-primary" />}
                </button>
              </li>
            );
          })}
        </ul>
      </SheetContent>
    </Sheet>
  );
}
