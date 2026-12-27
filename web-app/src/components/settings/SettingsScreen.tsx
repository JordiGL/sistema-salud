'use client';

import { SETTINGS_TAB_PARAM, parseSettingsTab, settingsTabValue, type SettingsTabId } from '@/lib/section';
import { useCallback, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Bell, FileText, Palette, ListPlus, Router, SlidersHorizontal, UserRound, Users } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAbility } from '@/components/profiles/use-ability';
import { ThresholdsSettings } from '@/components/thresholds/ThresholdsSettings';
import { NotificationSettings } from './NotificationSettings';
import { AppearanceSettings } from './AppearanceSettings';
import { AccountSettings } from '@/components/account/AccountSettings';
import { FamilySettings } from '@/components/family/FamilySettings';
import { ReportsSettings } from './ReportsSettings';
import { OptionListsSettings } from './OptionListsSettings';
import { DeviceSettings } from '@/components/devices/DeviceSettings';
import { useHasModule } from '@/components/modules-provider';

type SettingsTab = SettingsTabId;

const ALL_TABS: { id: SettingsTab; icon: typeof Bell }[] = [
  { id: 'lists', icon: ListPlus },
  { id: 'thresholds', icon: SlidersHorizontal },
  { id: 'report', icon: FileText },
  { id: 'notifications', icon: Bell },
  { id: 'family', icon: Users },
  { id: 'devices', icon: Router },
  { id: 'appearance', icon: Palette },
  { id: 'account', icon: UserRound },
];

/**
 * Pantalla de Ajustes (solo con sesión). Las pestañas se mantienen montadas
 * para no perder los cambios sin guardar (Umbrales, Informe) al cambiar de pestaña.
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
  const hasReport = useHasModule('report');
  const canEditReports = ability.can('update', 'ReportTemplate');
  const TABS = ALL_TABS.filter(
    ({ id }) => (id !== 'thresholds' || (hasThresholds && canEdit)) && (id !== 'report' || (hasReport && canEditReports)) && (id !== 'notifications' || hasAlerts) && (id !== 'devices' || hasDevices) && (id !== 'lists' || canEditLists),
  );
  const [tab, setTab] = useState<SettingsTab>(TABS.find(({ id }) => id === parseSettingsTab(initialTab))?.id ?? TABS[0].id);

  // Hay cambios sin guardar si los hay en cualquiera de las dos pestañas con «Guardar».
  const dirty = useRef({ thresholds: false, report: false });
  const mark = useCallback((id: 'thresholds' | 'report', value: boolean) => {
    dirty.current[id] = value;
    onDirtyChange?.(dirty.current.thresholds || dirty.current.report);
  }, [onDirtyChange]);
  const markThresholds = useCallback((value: boolean) => mark('thresholds', value), [mark]);
  const markReport = useCallback((value: boolean) => mark('report', value), [mark]);

  // La pestaña va en la dirección (se sustituye la entrada: «atrás» sale de Ajustes, no recorre pestañas).
  const changeTab = (next: SettingsTab) => {
    setTab(next);
    const url = new URL(window.location.href);
    url.searchParams.set(SETTINGS_TAB_PARAM, settingsTabValue(next));
    window.history.replaceState(window.history.state, '', url.pathname + url.search);
  };

  return (
    <Tabs value={tab} onValueChange={(v) => changeTab(v as SettingsTab)} className="bg-card border border-border rounded-2xl shadow-sm divide-y divide-border overflow-hidden animate-in fade-in duration-200">
      {/* Los nombres salen si caben todos; si no (móvil, tableta), solo los iconos, repartidos a lo ancho. */}
      <div className="@container p-3">
        <TabsList style={{ gridTemplateColumns: `repeat(${TABS.length}, minmax(0, 1fr))` }} className="grid h-auto w-full p-1 bg-muted border border-border rounded-xl @[54rem]:inline-flex @[54rem]:w-auto">
          {TABS.map(({ id, icon: Icon }) => (
            <TabsTrigger
              key={id}
              value={id}
              aria-label={t(`tabs.${id}`)}
              title={t(`tabs.${id}`)}
              className="gap-2 px-0.5 py-2 rounded-lg text-sm font-semibold @[54rem]:px-2.5"
            >
              <Icon size={16} className="size-5.5 shrink-0 @[54rem]:size-4" /> <span className="hidden @[54rem]:inline">{t(`tabs.${id}`)}</span>
            </TabsTrigger>
          ))}
        </TabsList>
      </div>

      {TABS.map(({ id }) => (
        <TabsContent key={id} value={id} forceMount className="mt-0 data-[state=inactive]:hidden data-[state=active]:animate-in data-[state=active]:fade-in data-[state=active]:duration-200">
          {id === 'thresholds' && <ThresholdsSettings onDirtyChange={markThresholds} />}
          {id === 'report' && <ReportsSettings onDirtyChange={markReport} />}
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
