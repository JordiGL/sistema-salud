'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations, useLocale } from 'next-intl';
import { toast } from 'sonner';
import {
  LayoutList, LayoutGrid, List,
  Table, Code
} from 'lucide-react';

// API
import { metricApi, authApi } from '@/lib/api';
import { clearSessionData } from '@/lib/clear-session-data';
import { useOfflineSync } from '@/hooks/useOfflineSync';
import { WifiOff, CloudUpload } from 'lucide-react';
import { Metric, HealthEvent } from '@/types/metrics';
import { downloadCSV, downloadXML } from '@/lib/export-utils';

// Componentes
import { MetricChart } from '@/components/charts/MetricChart';
import { CHART_CONFIGS, DashboardTab } from '@/components/charts/chart-configs';
import { ThresholdsProvider } from '@/components/thresholds/ThresholdsContext';
import { ThresholdsSettings } from '@/components/thresholds/ThresholdsSettings';
import type { ThresholdConfig } from '@/types/thresholds';
import { HistoryGridView } from '@/components/health-history/HistoryGridView';
import { HistoryTableView } from '@/components/health-history/HistoryTableView';
import { HealthDataForm } from '@/components/health-entry/HealthDataForm';
import { Button } from "@/components/ui/button";

import { Sidebar, SidebarContent } from '@/components/dashboard/Sidebar';

interface DashboardProps {
  initialMetrics: Metric[];
  initialEvents: HealthEvent[];
  initialThresholds: ThresholdConfig;
  /** Lo decide el servidor leyendo la cookie de sesión. */
  isAuthenticated: boolean;
}

export function Dashboard({ initialMetrics, initialEvents, initialThresholds, isAuthenticated }: DashboardProps) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();

  // --- ESTADO ---
  const [metrics, setMetrics] = useState<Metric[]>(initialMetrics);
  const [events, setEvents] = useState<HealthEvent[]>(initialEvents);
  const [isAdmin, setIsAdmin] = useState(isAuthenticated);

  const [activeTab, setActiveTab] = useState<DashboardTab>('history');
  // Pantalla en la que se estaba antes de abrir Umbrales, para volver al pulsar otra vez.
  const [previousTab, setPreviousTab] = useState<DashboardTab>('history');

  const changeTab = (tab: DashboardTab) => {
    if (tab === 'thresholds' && activeTab === 'thresholds') {
      setActiveTab(previousTab);
      return;
    }
    if (tab === 'thresholds') setPreviousTab(activeTab);
    setActiveTab(tab);
  };
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('table');

  // --- EFECTOS ---

  // Si el servidor envía datos o sesión nuevos (login, logout, router.refresh), se recogen.
  // Se ajusta el estado durante el render, como recomienda React, en lugar de en un efecto.
  const [serverProps, setServerProps] = useState({ isAuthenticated, initialMetrics, initialEvents });
  if (
    serverProps.isAuthenticated !== isAuthenticated ||
    serverProps.initialMetrics !== initialMetrics ||
    serverProps.initialEvents !== initialEvents
  ) {
    if (serverProps.isAuthenticated !== isAuthenticated) setIsAdmin(isAuthenticated);
    if (serverProps.initialMetrics !== initialMetrics) setMetrics(initialMetrics);
    if (serverProps.initialEvents !== initialEvents) setEvents(initialEvents);
    setServerProps({ isAuthenticated, initialMetrics, initialEvents });
  }

  const refreshData = useCallback(async () => {
    try {
      const [data, eventsData] = await Promise.all([
        metricApi.getAll(),
        metricApi.getEvents()
      ]);
      setMetrics(data);
      setEvents(eventsData);
    } catch (error) {
      console.error("Error al recargar los datos:", error);
      toast.error(t('Toast.loadError'));
    }
  }, [t]);

  const { isOnline, pendingCount } = useOfflineSync(refreshData);

  useEffect(() => {
    // El token antiguo se guardaba en localStorage; ahora va en una cookie httpOnly.
    localStorage.removeItem('health_token');

    // La API ha rechazado el token (caducado): se vuelve al modo invitado.
    function handleAuthLogout() {
      setIsAdmin(false);
      setActiveTab('history');
      router.refresh();
    }

    window.addEventListener('auth:logout', handleAuthLogout);
    return () => window.removeEventListener('auth:logout', handleAuthLogout);
  }, [router]);

  // --- FUNCIONES ---
  async function handleLogout() {
    try {
      await authApi.logout();
    } catch (error) {
      console.error("Error al cerrar sesión:", error);
    }
    await clearSessionData();
    setIsAdmin(false);
    setActiveTab('history');
    router.refresh();
  }

  // --- HEADER TITLE ---
  const getPageTitle = () => {
    switch (activeTab) {
      case 'history': return t('Tabs.history');
      case 'bp': return t('Charts.bpTitle');
      case 'pulse': return t('Charts.pulseTitle');
      case 'weight': return t('Charts.weightTitle');
      case 'spo2': return t('Charts.spo2Title');
      case 'ca125': return t('Charts.ca125Title');
      case 'thresholds': return t('Thresholds.title');
      default: return 'Vital.ai';
    }
  };

  return (
    <ThresholdsProvider initialThresholds={initialThresholds} metrics={metrics}>
    <div className="min-h-screen bg-background font-sans text-foreground flex">

      {/* --- DESKTOP SIDEBAR --- */}
      <aside className="hidden lg:flex w-[280px] flex-col border-r border-border bg-card fixed inset-y-0 left-0 z-40 shadow-sm">
        <SidebarContent
          isAdmin={isAdmin}
          activeTab={activeTab}
          setActiveTab={changeTab}
          onLogout={handleLogout}
        />
      </aside>

      {/* --- MAIN CONTENT WRAPPER --- */}
      <div className="flex-1 flex flex-col lg:pl-[280px] transition-all duration-300 w-full">

        {/* --- STICKY HEADER --- */}
        <header className="sticky top-0 z-30 w-full border-b border-border/40 bg-card/80 backdrop-blur lg:hidden">
          <div className="flex h-14 items-center px-4 gap-4">
            {/* Mobile Trigger (Hidden on Desktop) */}
            <Sidebar
              isAdmin={isAdmin}
              activeTab={activeTab}
              setActiveTab={changeTab}
              onLogout={handleLogout}
            />

            <div className="flex-1 flex items-center justify-between">
              <h1 className="font-bold text-lg tracking-tight lg:hidden">{getPageTitle()}</h1>
              <h1 className="font-bold text-xl tracking-tight hidden lg:block px-2">{getPageTitle()}</h1>
              {/* Optional: Add quick actions here if needed */}
            </div>
          </div>
        </header>

        <div className="max-w-7xl mx-auto p-4 md:p-8 space-y-8 w-full">

          {/* --- SIN CONEXIÓN / PENDIENTES --- */}
          {(!isOnline || pendingCount > 0) && (
            <div role="status" className="flex items-center gap-2 rounded-xl border border-border bg-muted/50 px-4 py-3 text-sm text-muted-foreground">
              {isOnline ? <CloudUpload size={16} /> : <WifiOff size={16} />}
              <span>
                {!isOnline && t('Offline.offline')}
                {!isOnline && pendingCount > 0 && ' · '}
                {pendingCount > 0 && t('Offline.pending', { count: pendingCount })}
              </span>
            </div>
          )}


          {/* --- FORMULARI --- */}
          {isAdmin && activeTab === 'history' && (
            <div className="mb-8">
              <HealthDataForm onSuccess={refreshData} />
            </div>
          )}

          {/* --- ÀREA DE CONTINGUT --- */}
          <div className="min-h-[500px]">

            {activeTab === 'history' && (
              <div className="animate-in fade-in slide-in-from-bottom-2 duration-500">

                {/* Contenidor Integrat */}
                <div className="bg-card border border-border rounded-xl shadow-sm overflow-hidden flex flex-col">

                  {/* HEADER DE LA SECCIÓ DE HISTORIAL */}
                  <div className="p-4 border-b border-border bg-muted/30 flex flex-row justify-between items-center gap-4">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold bg-primary/10 px-2.5 py-1 rounded-full border border-primary/20">
                        {metrics.length}
                      </span>
                    </div>

                    {/* Controls */}
                    <div className="flex items-center gap-3">
                      {/* Export Group */}
                      <div className="flex items-center bg-card rounded-lg border border-border p-1 shadow-sm">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => downloadCSV(metrics, 'historial_salud', t, locale)}
                          className="h-8 px-2 text-muted-foreground hover:text-foreground"
                          title={t('Dashboard.downloadCSV')}
                        >
                          <Table size={16} className="mr-1" /> <span className="text-xs font-bold">CSV</span>
                        </Button>
                        <div className="w-px h-4 bg-border mx-1"></div>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => downloadXML(metrics, 'historial_salud', t, locale)}
                          className="h-8 px-2 text-muted-foreground hover:text-foreground"
                          title={t('Dashboard.downloadXML')}
                        >
                          <Code size={16} className="mr-1" /> <span className="text-xs font-bold">XML</span>
                        </Button>
                      </div>

                      {/* View Toggle */}
                      {/* View Toggle */}
                      <div className="flex items-center bg-muted border border-border shadow-inner p-1 rounded-lg">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => setViewMode('grid')}
                          className={`h-8 w-8 rounded-md transition-all ${viewMode === 'grid' ? 'bg-background text-foreground shadow-sm ring-1 ring-black/5 dark:ring-white/10' : 'text-muted-foreground hover:text-foreground hover:bg-background/50'}`}
                          title={t('History.cardView')}
                        >
                          <LayoutGrid size={16} />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => setViewMode('table')}
                          className={`h-8 w-8 rounded-md transition-all ${viewMode === 'table' ? 'bg-background text-foreground shadow-sm ring-1 ring-black/5 dark:ring-white/10' : 'text-muted-foreground hover:text-foreground hover:bg-background/50'}`}
                          title={t('History.tableView')}
                        >
                          <List size={16} />
                        </Button>
                      </div>
                    </div>
                  </div>

                  {/* BODY */}
                  <div className={`min-h-[300px] ${viewMode === 'grid' ? 'p-6 bg-muted/10' : 'p-0'}`}>
                    {metrics.length === 0 ? (
                      <div className="flex flex-col items-center justify-center py-20 text-muted-foreground">
                        <div className="p-4 rounded-full bg-muted mb-4 opacity-50">
                          <LayoutList size={32} />
                        </div>
                        <p className="font-medium">{t('Dashboard.noRecords')}</p>
                      </div>
                    ) : (
                      <>
                        {viewMode === 'grid' ? (
                          <HistoryGridView
                            data={metrics}
                            isAdmin={isAdmin}
                            onRefresh={refreshData}
                          />
                        ) : (
                          <HistoryTableView
                            data={[...metrics, ...events]}
                            isAdmin={isAdmin}
                            onRefresh={refreshData}
                            embedded={true}
                          />
                        )}
                      </>
                    )}
                  </div>

                </div>
              </div>
            )}

            {activeTab === 'thresholds' && isAdmin && <ThresholdsSettings />}

            {activeTab !== 'history' && activeTab !== 'thresholds' && (
              <MetricChart key={activeTab} config={CHART_CONFIGS[activeTab]} data={metrics} events={events} />
            )}
          </div>
        </div>
      </div>
    </div>
    </ThresholdsProvider>
  );
}