'use client';

import { SETTINGS_TAB_PARAM, parseSettingsTab, settingsTabValue, type SettingsTabId } from '@/lib/section';
import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Bell, Palette, ListPlus, Router, SlidersHorizontal, UserRound, Users } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAbility } from '@/components/profiles/use-ability';
import { ThresholdsSettings } from '@/components/thresholds/ThresholdsSettings';
import { NotificationSettings } from './NotificationSettings';
import { AppearanceSettings } from './AppearanceSettings';
import { AccountSettings } from '@/components/account/AccountSettings';
import { FamilySettings } from '@/components/family/FamilySettings';
import { OptionListsSettings } from './OptionListsSettings';
import { DeviceSettings } from '@/components/devices/DeviceSettings';
import { useHasModule } from '@/components/modules-provider';

type SettingsTab = SettingsTabId;

const ALL_TABS: { id: SettingsTab; icon: typeof Bell }[] = [
  { id: 'lists', icon: ListPlus },
  { id: 'thresholds', icon: SlidersHorizontal },
  { id: 'notifications', icon: Bell },
  { id: 'family', icon: Users },
  { id: 'devices', icon: Router },
  { id: 'appearance', icon: Palette },
  { id: 'account', icon: UserRound },
];

/**
 * Pantalla de Ajustes (solo con sesión). Las pestañas se mantienen montadas
 * para no perder los cambios de Umbrales sin guardar al cambiar de pestaña.
 */
export function SettingsScreen({ onDirtyChange, initialTab }: { onDirtyChange?: (dirty: boolean) => void; initialTab?: string }) {
  const t = useTranslations('Settings');
  const hasDevices = useHasModule('devices');
  // Umbrales, Notificaciones y Base en casa son módulos: sin ellos no salen sus pestañas.
  const hasThresholds = useHasModule('thresholds');
  const hasAlerts = useHasModule('alerts');
  // Un lector no cambia los umbrales del perfil.
  const ability = useAbility();
  const canEdit = ability.can('update', 'Thresholds');
  const canEditLists = ability.can('update', 'Options');
  const TABS = ALL_TABS.filter(
    ({ id }) => (id !== 'thresholds' || (hasThresholds && canEdit)) && (id !== 'notifications' || hasAlerts) && (id !== 'devices' || hasDevices) && (id !== 'lists' || canEditLists),
  );
  const [tab, setTab] = useState<SettingsTab>(TABS.find(({ id }) => id === parseSettingsTab(initialTab))?.id ?? TABS[0].id);

  // La pestaña va en la dirección (se sustituye la entrada: «atrás» sale de Ajustes, no recorre pestañas).
  const changeTab = (next: SettingsTab) => {
    setTab(next);
    const url = new URL(window.location.href);
    url.searchParams.set(SETTINGS_TAB_PARAM, settingsTabValue(next));
    window.history.replaceState(window.history.state, '', url.pathname + url.search);
  };

  return (
    <Tabs value={tab} onValueChange={(v) => changeTab(v as SettingsTab)} className="bg-card border border-border rounded-2xl shadow-sm divide-y divide-border overflow-hidden animate-in fade-in duration-200">
      <div className="p-3">
        <TabsList style={{ gridTemplateColumns: `repeat(${TABS.length}, minmax(0, 1fr))` }} className="grid h-auto w-full p-1 bg-muted border border-border rounded-xl sm:inline-flex sm:w-auto">
          {TABS.map(({ id, icon: Icon }) => (
            <TabsTrigger
              key={id}
              value={id}
              aria-label={t(`tabs.${id}`)}
              title={t(`tabs.${id}`)}
              className="gap-2 px-2 py-2 rounded-lg text-sm font-semibold sm:px-4"
            >
              {/* En móvil solo el icono, para que quepan todas las pestañas */}
              <Icon size={16} className="size-5.5 shrink-0 sm:size-4" /> <span className="hidden sm:inline">{t(`tabs.${id}`)}</span>
            </TabsTrigger>
          ))}
        </TabsList>
      </div>

      {TABS.map(({ id }) => (
        <TabsContent key={id} value={id} forceMount className="mt-0 data-[state=inactive]:hidden data-[state=active]:animate-in data-[state=active]:fade-in data-[state=active]:duration-200">
          {id === 'thresholds' && <ThresholdsSettings onDirtyChange={onDirtyChange} />}
          {id === 'notifications' && <NotificationSettings />}
          {id === 'family' && <FamilySettings />}
          {id === 'devices' && <DeviceSettings />}
          {id === 'lists' && <OptionListsSettings />}
          {id === 'appearance' && <AppearanceSettings />}
          {id === 'account' && <AccountSettings />}
        </TabsContent>
      ))}
    </Tabs>
  );
}
