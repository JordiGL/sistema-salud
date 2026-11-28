'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Bell, Palette, SlidersHorizontal } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ThresholdsSettings } from '@/components/thresholds/ThresholdsSettings';
import { NotificationSettings } from './NotificationSettings';
import { AppearanceSettings } from './AppearanceSettings';

type SettingsTab = 'thresholds' | 'notifications' | 'appearance';

const TABS: { id: SettingsTab; icon: typeof Bell }[] = [
  { id: 'thresholds', icon: SlidersHorizontal },
  { id: 'notifications', icon: Bell },
  { id: 'appearance', icon: Palette },
];

/**
 * Pantalla de Ajustes (solo con sesión). Las pestañas se mantienen montadas
 * para no perder los cambios de Umbrales sin guardar al cambiar de pestaña.
 */
export function SettingsScreen({ onDirtyChange }: { onDirtyChange?: (dirty: boolean) => void }) {
  const t = useTranslations('Settings');
  const [tab, setTab] = useState<SettingsTab>('thresholds');

  return (
    <Tabs value={tab} onValueChange={(v) => setTab(v as SettingsTab)} className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-500">
      <TabsList className="h-auto p-1 bg-muted/50 border border-border rounded-xl">
        {TABS.map(({ id, icon: Icon }) => (
          <TabsTrigger
            key={id}
            value={id}
            aria-label={t(`tabs.${id}`)}
            title={t(`tabs.${id}`)}
            className="gap-2 px-4 py-2 rounded-lg text-sm font-semibold"
          >
            {/* En móvil solo el icono, para que quepan las tres pestañas */}
            <Icon size={16} /> <span className="hidden sm:inline">{t(`tabs.${id}`)}</span>
          </TabsTrigger>
        ))}
      </TabsList>

      {TABS.map(({ id }) => (
        <TabsContent key={id} value={id} forceMount className="mt-0 data-[state=inactive]:hidden">
          {id === 'thresholds' && <ThresholdsSettings onDirtyChange={onDirtyChange} />}
          {id === 'notifications' && <NotificationSettings />}
          {id === 'appearance' && <AppearanceSettings />}
        </TabsContent>
      ))}
    </Tabs>
  );
}
