'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Activity, Calendar, ChevronDown, ChevronUp, Plus } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { useCurrentProfile, useProfiles } from '@/components/profiles/profile-context';
import { MetricEntryForm } from './MetricEntryForm';
import { EventEntryForm } from './EventEntryForm';
import type { DataChange } from '@/types/metrics';

type EntryTab = 'metrics' | 'events';

interface HealthDataFormProps {
  onSuccess: (change?: DataChange) => void;
  /** Empieza desplegado (enlace `?nuevo=1`, recordatorio, acceso directo). */
  initialOpen?: boolean;
}

/** Panel plegable para añadir registros o eventos. */
export function HealthDataForm({ onSuccess, initialOpen = false }: HealthDataFormProps) {
  const profile = useCurrentProfile();
  const profiles = useProfiles();
  const t = useTranslations();
  const [isOpen, setIsOpen] = useState(initialOpen);
  const [activeTab, setActiveTab] = useState<EntryTab>('metrics');

  const openTab = (tab: EntryTab) => {
    setActiveTab(tab);
    setIsOpen(true);
  };

  const tabButton = (tab: EntryTab, icon: React.ReactNode, label: string) => (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      onClick={() => openTab(tab)}
      aria-pressed={activeTab === tab}
      className={cn(
        'h-8 px-2.5 gap-1.5 flex-1 sm:flex-none rounded-md text-xs font-medium transition-all',
        activeTab === tab
          ? 'bg-segment text-foreground shadow-sm ring-1 ring-black/5 dark:ring-white/10'
          : 'text-muted-foreground hover:text-foreground hover:bg-segment/50'
      )}
    >
      {icon}
      <span>{label}</span>
    </Button>
  );

  return (
    <div className={`bg-card rounded-2xl shadow-sm border border-border animate-in fade-in duration-700 overflow-hidden transition-all ${isOpen ? 'ring-1 ring-border' : ''}`}>
      {/* CABECERA */}
      <div
        onClick={() => setIsOpen(!isOpen)}
        className={`flex flex-wrap justify-between items-center gap-3 p-4 cursor-pointer transition-colors select-none ${isOpen ? 'bg-muted/50 border-b border-border' : 'bg-card'}`}
        title={isOpen ? t('Form.toggleCollapse') : t('Form.toggleExpand')}
      >
        {/* Título claro: aquí se añade un registro. */}
        <div className="order-1 mr-auto flex items-center gap-2 font-semibold text-foreground whitespace-nowrap">
          <span className="flex items-center justify-center w-8 h-8 rounded-lg bg-primary/10 text-primary">
            <Plus size={18} />
          </span>
          {t('Form.newEntry')}
          {/* Con varios perfiles, en cuál se va a apuntar. */}
          {profiles.length > 1 && profile && (
            <span className="min-w-0 max-w-[40vw] truncate font-normal text-muted-foreground">· {profile.name}</span>
          )}
        </div>

        {/* Tipo de registro: medición o evento. En móvil va debajo, a todo el ancho. */}
        <div className="order-3 w-full sm:order-2 sm:w-auto flex items-center bg-muted border border-border shadow-inner p-1 rounded-lg" onClick={e => e.stopPropagation()}>
            {tabButton('metrics', <Activity size={16} />, t('Form.tabMetric'))}
            {tabButton('events', <Calendar size={16} />, t('Form.tabEvent'))}
        </div>
        <div className="order-2 sm:order-3 text-muted-foreground">
            {isOpen ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
        </div>
      </div>

      {/* CUERPO: los dos formularios siguen montados para no perder lo escrito al cambiar de pestaña o plegar. */}
      <div className={cn('p-6 animate-in fade-in duration-300', !isOpen && 'hidden')}>
        <div className={cn(activeTab !== 'metrics' && 'hidden')}>
          <MetricEntryForm onSuccess={onSuccess} />
        </div>
        <div className={cn(activeTab !== 'events' && 'hidden')}>
          <EventEntryForm onSuccess={onSuccess} />
        </div>
      </div>
    </div>
  );
}
