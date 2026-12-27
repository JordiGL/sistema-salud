'use client';

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import {
  LayoutGrid, List
} from 'lucide-react';

// API
import { metricApi, authApi, setCurrentProfile } from '@/lib/api';
import type { Profile } from '@/types/profile';
import { ModulesProvider, type AppModule } from '@/components/modules-provider';
import { MeasuresProvider } from '@/components/measures-provider';
import { OptionsProvider } from '@/components/options-provider';
import { CustomMeasuresProvider } from '@/components/custom-measures-provider';
import { ReportTemplatesProvider } from '@/components/report/report-templates-provider';
import type { CustomMeasure } from '@/lib/custom-measures';
import { ProfileProvider } from '@/components/profiles/profile-context';
import { abilityFor } from '@/components/profiles/use-ability';
import { AuthorsProvider } from '@/components/profiles/authors-context';
import { PROFILE_COOKIE } from '@/lib/profile-choice';
import { measuresWithData, onlyMeasures, type ProfileMeasure } from '@/lib/measures';
import { LAYER_KEY } from '@/lib/close-on-back';
import { ProfileSheet } from '@/components/profiles/ProfileSheet';
import { NEW_ENTRY_PARAM, SECTION_PARAM, SETTINGS_TAB_PARAM, parseSection, sectionValue } from '@/lib/section';

/** Marca de las entradas del historial que crea la app al cambiar de pantalla. */
const APP_ENTRY = 'vitalaiScreen';
import { clearSessionData } from '@/lib/clear-session-data';
import { useOfflineSync } from '@/hooks/useOfflineSync';
import { FileText, WifiOff, CloudUpload, Search, UserRound, ChevronsUpDown, SlidersHorizontal, Plus } from 'lucide-react';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import type { Metric, HealthEvent, DataChange } from '@/types/metrics';
import { ExportButtons } from '@/components/health-history/ExportButtons';
import { ColumnChooser } from '@/components/health-history/ColumnChooser';
import { DeviceOfflineNotice } from '@/components/devices/DeviceOfflineNotice';
import { OlderMetricsNotice, OlderMetricsProvider } from '@/components/health-history/older-metrics';
import { DEVICE_HISTORY_DAYS } from '@/lib/constants';
import { useViewMode } from '@/hooks/useViewMode';

// Componentes
import { DashboardTab } from '@/components/charts/chart-configs';
import { ThresholdsProvider } from '@/components/thresholds/ThresholdsContext';
import { ChartSkeleton } from '@/components/charts/ChartSkeleton';
import type { ThresholdConfig } from '@/types/thresholds';
import { HistoryBody } from '@/components/health-history/HistoryBody';
import { withViewTransition } from '@/lib/view-transition';
import { NewEntryScreen } from '@/components/health-entry/NewEntryScreen';
import { PickLabPdf } from '@/components/lab-import/PickLabPdf';
import type { LabReport } from '@/lib/lab/parse';
import { Button } from "@/components/ui/button";

import { Sidebar, SidebarContent } from '@/components/dashboard/Sidebar';
import { Segmented } from '@/components/ui/segmented';
import { markAdded, markLeaving, useHasAdded } from '@/lib/item-motion';
import { Badge } from '@/components/ui/badge';

// Gráficas y Ajustes se descargan aparte, al abrirlos: Registros no necesita su código.
// Con su catálogo de pruebas: solo se descarga al subir un análisis.
const LabReview = dynamic(() => import('@/components/lab-import/LabReview').then((m) => m.LabReview), { ssr: false });
const loadChart = () => import('@/components/charts/ActiveChart');
const loadSettings = () => import('@/components/settings/SettingsScreen');
const ActiveChart = dynamic(() => loadChart().then(m => m.ActiveChart), { ssr: false, loading: () => <ChartSkeleton /> });
const SettingsScreen = dynamic(() => loadSettings().then(m => m.SettingsScreen), { ssr: false });

/** Sustituye (o añade) un registro y deja la lista del más reciente al más antiguo, como la API. */
function upsertNewestFirst<T extends { id: string }>(list: T[], item: T, dateOf: (item: T) => string): T[] {
  return [...list.filter(x => x.id !== item.id), item].sort((a, b) => Date.parse(dateOf(b)) - Date.parse(dateOf(a)));
}

interface DashboardProps {
  /** Perfil cuyos datos se muestran. */
  profile: Profile;
  /** Si viene, la app se abre en Ajustes, en esa pestaña. */
  openSettingsTab?: string;
  /** Todos los perfiles de la cuenta (para el selector). */
  profiles: Profile[];
  /** Cuenta con la sesión abierta (para la cola sin conexión). */
  userId: string | null;
  /** Módulos activos de la cuenta. */
  /** La dirección pide el formulario de nuevo registro (`?nuevo=1`). */
  openNewEntry?: boolean;
  /** Pestaña de Ajustes de la dirección (`?pestana=`). */
  settingsTab?: string;
  /** Pantalla de la dirección (`?seccion=`); sin ella o desconocida, Registros. */
  initialSection?: string;
  modules: readonly AppModule[];
  /** Medidas que lleva el perfil. */
  measures: readonly ProfileMeasure[];
  initialMetrics: Metric[];
  initialEvents: HealthEvent[];
  /** Mediciones antiguas de una base que no vienen en initialMetrics. */
  initialOlderMetrics: number;
  initialThresholds: ThresholdConfig;
}

/** Cada cuánto se piden los datos nuevos mientras se mira la pantalla, y el mínimo entre dos. */
const AUTO_REFRESH_MS = 60_000;
const AUTO_REFRESH_MIN_MS = 15_000;

export function Dashboard({ profile, profiles, settingsTab, openNewEntry, initialSection, userId, modules, measures: initialMeasures, initialMetrics, initialEvents, initialOlderMetrics, initialThresholds }: DashboardProps) {
  // Antes de que ningún hijo llame a la API (sus efectos se ejecutan antes que los de aquí).
  setCurrentProfile(profile.id, userId);
  // El perfil aún no está en el contexto (se pone más abajo): se miran sus permisos aquí.
  const canEdit = abilityFor(profile.role).can('create', 'Metric');

  // Se recuerda en el dispositivo el último perfil abierto (solo su id). Con uno solo no hace
  // falta: con la cookie, la app se abriría con una redirección de más (proxy.ts).
  const several = profiles.length > 1;
  useEffect(() => {
    const value = several ? encodeURIComponent(profile.id) : '';
    document.cookie = `${PROFILE_COOKIE}=${value}; path=/; max-age=${several ? 31536000 : 0}; samesite=lax`;
  }, [profile.id, several]);

  const t = useTranslations();
  const router = useRouter();

  // --- ESTADO ---
  const [allMetrics, setMetrics] = useState<Metric[]>(initialMetrics);
  const [measures, setMeasures] = useState(initialMeasures);
  // Las medidas desactivadas no se muestran (siguen guardadas).
  const metrics = useMemo(() => onlyMeasures(allMetrics, measures), [allMetrics, measures]);
  const [events, setEvents] = useState<HealthEvent[]>(initialEvents);
  const [older, setOlder] = useState(initialOlderMetrics);
  const [loadingOlder, setLoadingOlder] = useState(false);
  // Solo tienen pantalla en el menú las medidas con algún registro. Se mantiene la misma lista
  // mientras no cambie, para no repetir los efectos que dependen de ella.
  const chartKey = measuresWithData(allMetrics, measures, older).join(',');
  const chartMeasures = useMemo(() => (chartKey ? (chartKey.split(',') as ProfileMeasure[]) : []), [chartKey]);

  const [menuOpen, setMenuOpen] = useState(false);
  // Móvil: hoja para elegir el perfil.
  const [profilesOpen, setProfilesOpen] = useState(false);
  // «Nuevo registro» solo para quien puede apuntar; con `?nuevo=1` se abre ya.
  const guard = useCallback((tab: DashboardTab): DashboardTab => (tab === 'new' && !canEdit ? 'history' : tab), [canEdit]);
  const [startNew] = useState(Boolean(openNewEntry) && canEdit);
  const pendingNew = useRef(startNew);
  // Las carga el proveedor; aquí solo para el título de su gráfica.
  const [ownMeasures, setOwnMeasures] = useState<readonly CustomMeasure[]>([]);
  const [activeTab, setActiveTab] = useState<DashboardTab>(
    startNew && !initialSection ? 'new' : guard(parseSection(initialSection, chartMeasures, modules)),
  );
  // Pantalla en la que se estaba antes de abrir Umbrales, para volver al pulsar otra vez.
  const [previousTab, setPreviousTab] = useState<DashboardTab>('history');

  // Cambios sin guardar en la pantalla abierta: los umbrales, o un análisis a medio repasar.
  const [unsaved, setUnsaved] = useState(false);

  // El análisis que se está repasando: ocupa «Nuevo registro» y se olvida al salir de ahí.
  const [labReport, setLabReport] = useState<LabReport | null>(null);
  const [seenTab, setSeenTab] = useState(activeTab);
  if (seenTab !== activeTab) {
    setSeenTab(activeTab);
    if (activeTab !== 'new') setLabReport(null);
  }

  // Salir con cambios sin guardar: se pregunta antes (con los botones o con «atrás»).
  const [leaving, setLeaving] = useState<{ tab: DashboardTab; back: boolean } | null>(null);
  const latest = useRef({ activeTab, unsaved });
  useEffect(() => {
    latest.current = { activeTab, unsaved };
  });
  // Los «popstate» que provoca la propia pantalla al deshacer un «atrás».
  const ignorePop = useRef(0);

  const confirmLeave = () => {
    if (!leaving) return;
    const { tab, back } = leaving;
    setLeaving(null);
    setUnsaved(false);
    latest.current.unsaved = false;
    if (back) window.history.back();
    else changeTab(tab, true);
  };

  const openReport = (report: LabReport) => {
    setLabReport(report);
    showTab('new');
  };
  // Ya se ha preguntado si había algo repasado.
  const closeReport = () => {
    setUnsaved(false);
    latest.current.unsaved = false;
    if (window.history.state?.[APP_ENTRY]) window.history.back();
    else showTab('history', true);
  };

  const changeTab = (tab: DashboardTab, discardChanges = false) => {
    if (unsaved && !discardChanges && tab !== activeTab) {
      setLeaving({ tab, back: false });
      return;
    }
    if (tab === 'settings' && activeTab === 'settings') {
      if (unsaved && !discardChanges) {
        setLeaving({ tab: previousTab, back: false });
        return;
      }
      // Cerrar Ajustes: si se llegó desde otra pantalla de la app, «atrás» (así no queda una
      // entrada de Ajustes por delante); si se llegó por un enlace directo, se sustituye.
      if (window.history.state?.[APP_ENTRY]) window.history.back();
      else showTab(previousTab, true);
      return;
    }
    // Pulsar la pantalla en la que ya se está no añade nada al historial.
    if (tab === activeTab) return;
    if (tab === 'settings') setPreviousTab(activeTab);
    showTab(tab);
  };

  // La pantalla abierta va en la dirección: recargar, copiar el enlace y «atrás» funcionan.
  const showTab = (tab: DashboardTab, replace = false) => {
    withViewTransition(() => setActiveTab(tab));
    const url = new URL(window.location.href);
    const value = sectionValue(tab);
    if (value) url.searchParams.set(SECTION_PARAM, value);
    else url.searchParams.delete(SECTION_PARAM);
    // La pestaña de Ajustes solo vale dentro de Ajustes.
    url.searchParams.delete(SETTINGS_TAB_PARAM);
    const target = url.pathname + url.search;
    // Con el menú abierto, su entrada pasa a ser la de la pantalla nueva (ver close-on-back.ts).
    if (replace) window.history.replaceState(null, '', target);
    else if (window.history.state?.[LAYER_KEY]) window.history.replaceState({ [APP_ENTRY]: true }, '', target);
    else window.history.pushState({ [APP_ENTRY]: true }, '', target);
  };

  // «Atrás» y «adelante» del navegador: se abre la pantalla de la dirección. También al
  // arrancar: sin conexión la página llega guardada sin pantalla y la dirección manda.
  useEffect(() => {
    const fromUrl = () => {
      if (ignorePop.current > 0) {
        ignorePop.current -= 1;
        return;
      }
      let value = new URL(window.location.href).searchParams.get(SECTION_PARAM);
      // `?nuevo=1`: la primera vez abre «Nuevo registro» y su dirección.
      if (value === null && pendingNew.current) {
        pendingNew.current = false;
        value = sectionValue('new');
        const url = new URL(window.location.href);
        url.searchParams.set(SECTION_PARAM, value as string);
        window.history.replaceState(window.history.state, '', url.pathname + url.search);
      }
      const target = guard(parseSection(value, chartMeasures, modules));
      const { activeTab: current, unsaved: dirty } = latest.current;
      if (dirty && target !== current) {
        // «Atrás» no se puede impedir: se deshace y se pregunta.
        ignorePop.current += 1;
        window.history.forward();
        setLeaving({ tab: target, back: true });
        return;
      }
      if (target !== current) withViewTransition(() => setActiveTab(target));
    };
    fromUrl();
    window.addEventListener('popstate', fromUrl);
    return () => window.removeEventListener('popstate', fromUrl);
  }, [chartMeasures, modules, guard]);
  // Tarjetas o tabla: se recuerda en el dispositivo (en móvil empieza con tarjetas).
  const [viewMode, setViewMode] = useViewMode();
  const [showFilters, setShowFilters] = useState(false);
  const [shownCount, setShownCount] = useState<number | null>(null);

  // --- EFECTOS ---

  // Si el servidor envía datos nuevos (router.refresh), se recogen.
  // Se ajusta el estado durante el render, como recomienda React, en lugar de en un efecto.
  const [serverProps, setServerProps] = useState({ initialMetrics, initialEvents, initialMeasures });
  if (
    serverProps.initialMetrics !== initialMetrics ||
    serverProps.initialEvents !== initialEvents ||
    serverProps.initialMeasures !== initialMeasures
  ) {
    if (serverProps.initialMetrics !== initialMetrics) {
      setMetrics(initialMetrics);
      setOlder(initialOlderMetrics);
    }
    if (serverProps.initialEvents !== initialEvents) setEvents(initialEvents);
    if (serverProps.initialMeasures !== initialMeasures) setMeasures(initialMeasures);
    setServerProps({ initialMetrics, initialEvents, initialMeasures });
  }

  const refreshData = useCallback(async (change?: DataChange, silent = false) => {
    // Lo que acaba de cambiar se aplica aquí mismo, sin volver a pedirlo todo.
    if (change) {
      if ('deletedId' in change) {
        markLeaving(change.deletedId, () => {
          if (change.kind === 'metric') setMetrics(list => list.filter(m => m.id !== change.deletedId));
          else setEvents(list => list.filter(e => e.id !== change.deletedId));
        });
      } else if (change.kind === 'metric') {
        setMetrics(list => upsertNewestFirst(list, change.saved, m => m.createdAt));
      } else {
        setEvents(list => upsertNewestFirst(list, change.saved, e => e.date));
      }
      return;
    }
    try {
      const [data, eventsData] = await Promise.all([
        // Lo mismo que había: si faltaban las antiguas de la base, siguen sin pedirse.
        metricApi.getAll(older > 0 ? { deviceDays: DEVICE_HISTORY_DAYS } : undefined),
        metricApi.getEvents()
      ]);
      setMetrics(data);
      setEvents(eventsData);
    } catch (error) {
      console.error("Error al recargar los datos:", error);
      if (!silent) toast.error(t('Toast.loadError'));
    }
  }, [older, t]);

  const loadAllMetrics = useCallback(async () => {
    setLoadingOlder(true);
    try {
      const data = await metricApi.getAll();
      setMetrics(data);
      setOlder(0);
      return onlyMeasures(data, measures);
    } catch (error) {
      console.error("Error al cargar el historial completo:", error);
      toast.error(t('Toast.loadError'));
      return null;
    } finally {
      setLoadingOlder(false);
    }
  }, [measures, t]);
  // Las de una base son solo de pulso: sin esa medida no faltan.
  const olderCount = measures.includes('pulse') ? older : 0;
  const olderMetrics = useMemo(
    () => ({ count: olderCount, loading: loadingOlder, loadAll: loadAllMetrics }),
    [olderCount, loadingOlder, loadAllMetrics],
  );

  const { isOnline, pendingCount } = useOfflineSync(refreshData);
  const justAdded = useHasAdded();
  const totalCount = metrics.length + events.length + olderCount;
  const countText = shownCount !== null && shownCount !== totalCount ? t('History.countOf', { shown: shownCount, total: totalCount }) : totalCount;

  // Lo que llega solo (una base en casa, otro móvil) aparece sin recargar: al volver a la
  // pestaña y, mientras se está mirando, cada minuto. Sin avisos de error: se reintenta.
  useEffect(() => {
    if (!isOnline) return;
    let last = Date.now();
    const refresh = () => {
      if (document.visibilityState !== 'visible' || Date.now() - last < AUTO_REFRESH_MIN_MS) return;
      last = Date.now();
      void refreshData(undefined, true);
    };
    const timer = setInterval(refresh, AUTO_REFRESH_MS);
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('focus', refresh);
    };
  }, [isOnline, refreshData]);

  // Lo que llega del formulario de nuevo registro es nuevo: se resalta en la lista.
  const addRecord = (change?: DataChange) => {
    if (change && 'saved' in change) markAdded(change.saved.id);
    refreshData(change);
  };

  // Con el móvil libre, se adelanta la descarga para que al abrirlos ya estén.
  useEffect(() => {
    const preload = () => { void loadChart(); void loadSettings(); };
    if ('requestIdleCallback' in window) {
      const id = window.requestIdleCallback(preload, { timeout: 4000 });
      return () => window.cancelIdleCallback(id);
    }
    const timer = setTimeout(preload, 2000);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    // El token antiguo se guardaba en localStorage; ahora va en una cookie httpOnly.
    localStorage.removeItem('health_token');

    // La API ha rechazado el token (caducado): al recargar, el servidor lleva al login.
    function handleAuthLogout() {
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
      case 'new': return t('Tabs.new');
      case 'settings': return t('Settings.title');
      case 'glucose': case 'hba1c': case 'temperature': case 'bodyFat': case 'muscleMass': case 'bodyWater': case 'basalMetabolism':
        return t(`ExtraMeasures.${activeTab}`);
      default: return ownMeasures.find((m) => m.key === activeTab)?.name ?? 'Vitalai';
    }
  };

  // El título de la pestaña del navegador dice dónde se está (y de quién, con varios perfiles).
  // Next vuelve a poner el título general tras un cambio de ruta (sin volver a pintar esto):
  // se vigila y se restablece.
  const pageTitle = [getPageTitle(), profiles.length > 1 ? profile.name : null, 'Vitalai'].filter(Boolean).join(' · ');
  useEffect(() => {
    const apply = () => {
      if (document.title !== pageTitle) document.title = pageTitle;
    };
    apply();
    const observer = new MutationObserver(apply);
    observer.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => observer.disconnect();
  }, [pageTitle]);

  // `?nuevo=1` ya cumplió: fuera de la dirección, para que recargar no vuelva a abrirlo.
  useEffect(() => {
    if (!openNewEntry) return;
    const url = new URL(window.location.href);
    url.searchParams.delete(NEW_ENTRY_PARAM);
    window.history.replaceState(window.history.state, '', url.pathname + url.search);
  }, [openNewEntry]);

  // Si la pantalla de la dirección no existe para este perfil o cuenta (otra medida, otro módulo),
  // se abre Registros y la dirección se corrige, sin añadir entrada al historial.
  useEffect(() => {
    const url = new URL(window.location.href);
    const asked = url.searchParams.get(SECTION_PARAM);
    if (asked && sectionValue(guard(parseSection(asked, chartMeasures, modules))) !== asked) {
      url.searchParams.delete(SECTION_PARAM);
      url.searchParams.delete(SETTINGS_TAB_PARAM);
      window.history.replaceState(window.history.state, '', url.pathname + url.search);
    }
  }, [chartMeasures, modules, guard]);

  return (
    <ModulesProvider modules={modules}>
    <MeasuresProvider measures={measures} onChange={setMeasures}>
    <ProfileProvider profile={profile} profiles={profiles}>
    <OptionsProvider>
    <CustomMeasuresProvider onChange={setOwnMeasures}>
    <ReportTemplatesProvider>
    <AuthorsProvider>
    <ThresholdsProvider initialThresholds={initialThresholds} metrics={metrics}>
    <OlderMetricsProvider value={olderMetrics}>
    <div className="app-background min-h-screen bg-background font-sans text-foreground flex">

      {/* --- DESKTOP SIDEBAR --- */}
      <aside className="hidden lg:flex w-[280px] flex-col border-r border-border bg-card fixed inset-y-0 left-0 z-40 shadow-sm">
        <SidebarContent
          activeTab={activeTab}
          setActiveTab={changeTab}
          onLogout={handleLogout}
          chartMeasures={chartMeasures}
        />
      </aside>

      {/* --- MAIN CONTENT WRAPPER --- */}
      <div className="flex-1 flex flex-col lg:pl-[280px] transition-all duration-300 w-full">

        {/* --- STICKY HEADER --- */}
        <header className="sticky top-0 z-30 w-full border-b border-border/40 bg-card/95 lg:hidden">
          <div className="flex h-14 items-center px-4 gap-4">
            {/* Mobile Trigger (Hidden on Desktop) */}
            <Sidebar
              open={menuOpen}
              onOpenChange={setMenuOpen}
              activeTab={activeTab}
              setActiveTab={changeTab}
              onLogout={handleLogout}
              chartMeasures={chartMeasures}
            />

            <div className="flex min-w-0 flex-1 items-center justify-between gap-3">
              <h1 className="shrink-0 whitespace-nowrap font-bold text-lg tracking-tight lg:hidden">{getPageTitle()}</h1>
              {/* Con varios perfiles, de quién son los datos que se ven; al tocarlo se elige. */}
              {profiles.length > 1 && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setProfilesOpen(true)}
                  aria-haspopup="dialog"
                  aria-label={t('Profiles.switch')}
                  className="ml-auto min-w-24 max-w-[52%] shrink gap-2 px-3 lg:hidden"
                >
                  <UserRound className="shrink-0 text-primary" />
                  <span className="truncate">{profile.name}</span>
                  <ChevronsUpDown className="shrink-0 text-muted-foreground" />
                </Button>
              )}
              <h1 className="font-bold text-xl tracking-tight hidden lg:block px-2">{getPageTitle()}</h1>
            </div>
          </div>
        </header>
        <ProfileSheet open={profilesOpen} onOpenChange={setProfilesOpen} />

        <div className="max-w-7xl mx-auto p-4 md:p-8 space-y-8 w-full animate-in fade-in duration-200">

          {/* --- SIN CONEXIÓN / PENDIENTES --- */}
          {(!isOnline || pendingCount > 0) && (
            <div role="status" className="flex items-center gap-2 rounded-xl border border-border bg-muted px-4 py-3 text-sm text-muted-foreground">
              {isOnline ? <CloudUpload size={16} /> : <WifiOff size={16} />}
              <span>
                {!isOnline && t('Offline.offline')}
                {!isOnline && pendingCount > 0 && ' · '}
                {pendingCount > 0 && t('Offline.pending', { count: pendingCount })}
              </span>
            </div>
          )}


          {/* --- NUEVO REGISTRO (un lector no añade registros) --- */}
          {activeTab === 'new' && canEdit && (labReport ? (
            <LabReview
              report={labReport}
              onClose={closeReport}
              onSaved={(...changes) => {
                for (const change of changes) addRecord(change);
                showTab('history', true);
              }}
              onDirtyChange={setUnsaved}
            />
          ) : (
            <NewEntryScreen
              onSaved={(change) => {
                addRecord(change);
                showTab('history', true);
              }}
            />
          ))}

          {/* --- CONTENIDO --- */}
          <div className={activeTab === 'new' ? 'hidden' : 'min-h-[500px]'}>

              <div hidden={activeTab !== 'history'}>

                <DeviceOfflineNotice />
                <OlderMetricsNotice className="mb-6" />

                {/* Contenedor del historial */}
                <div className="bg-card border border-border rounded-xl shadow-sm flex flex-col">

                  {/* CABECERA DEL HISTORIAL */}
                  {/* En móvil: contador y vista en la primera línea, exportar debajo a todo el ancho. */}
                  <div className="rounded-t-xl p-4 border-b border-border bg-muted/30 flex flex-wrap items-center justify-between gap-3">
                    {/* Total de registros; con filtros, cuántos se ven de ese total ("12 de 291"). */}
                    {/* En la tabla del móvil, el contador sale en la celda de la fecha. */}
                    <Badge tone="count" className={`order-1 ${justAdded ? 'count-pop' : ''} ${viewMode === 'table' ? 'max-sm:hidden' : ''}`}>
                      {countText}
                    </Badge>

                    <ExportButtons
                      metrics={metrics}
                      events={events}
                      report
                      wholeHistory
                      className="order-3 w-full sm:order-2 sm:w-auto sm:ml-auto"
                    />

                    {/* Filtros (ocultos de entrada) y vista: tarjetas o tabla */}
                    <div className="order-2 ml-auto flex items-center gap-2 sm:order-3">
                    {viewMode === 'table' && metrics.length + events.length > 0 && <ColumnChooser metrics={metrics} />}
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setShowFilters((v) => !v)}
                      aria-pressed={showFilters}
                      aria-label={t('History.filters')}
                      title={t('History.filters')}
                      className={`h-10 w-10 rounded-lg border border-border transition-all ${showFilters ? 'bg-primary text-primary-foreground hover:bg-primary-hover hover:text-primary-foreground' : 'bg-muted text-muted-foreground hover:text-foreground'}`}
                    >
                      <Search size={16} />
                    </Button>
                    <Segmented
                      label={t('History.view')}
                      value={viewMode}
                      onChange={setViewMode}
                      className="shadow-inner"
                      optionClassName="w-8 px-0"
                      options={[
                        { value: 'grid', label: <LayoutGrid size={16} />, title: t('History.cardView') },
                        { value: 'table', label: <List size={16} />, title: t('History.tableView') },
                      ]}
                    />
                    {/* Junto a la lista donde aparecerá lo apuntado; en el móvil, solo el «+». */}
                    {canEdit && <PickLabPdf onRead={openReport} />}
                    {canEdit && (
                      <Button
                        type="button"
                        variant="ghost"
                        onClick={() => changeTab('new')}
                        aria-label={t('Tabs.new')}
                        title={t('Tabs.new')}
                        className="h-10 w-10 gap-2 rounded-lg border border-border bg-muted p-0 text-muted-foreground hover:text-foreground sm:w-auto sm:px-4"
                      >
                        <Plus size={18} />
                        <span className="hidden sm:inline">{t('Tabs.new')}</span>
                      </Button>
                    )}
                    </div>
                  </div>

                  {/* BODY: filtros y registros */}
                  <div className="overflow-clip rounded-b-xl">
                    <HistoryBody
                      metrics={metrics}
                      events={events}
                      viewMode={viewMode}
                      showFilters={showFilters}
                      onCountChange={setShownCount}
                      count={<Badge tone="count" className={justAdded ? 'count-pop' : ''}>{countText}</Badge>}
                      onRefresh={refreshData}
                    />
                  </div>

                </div>
              </div>

            {activeTab === 'settings' && <SettingsScreen onDirtyChange={setUnsaved} initialTab={settingsTab} />}

            {activeTab !== 'history' && activeTab !== 'settings' && activeTab !== 'new' && (
              <>
                {activeTab === 'pulse' && <OlderMetricsNotice className="mb-6" />}
                <ActiveChart tab={activeTab} data={metrics} events={events} />
              </>
            )}
          </div>
        </div>
      </div>
    </div>
    <ConfirmDialog
      open={leaving !== null}
      closeOnBack={false}
      icon={activeTab === 'new' ? <FileText size={22} /> : <SlidersHorizontal size={22} />}
      title={t(activeTab === 'new' ? 'LabImport.leaveTitle' : 'Thresholds.unsavedTitle')}
      description={t(activeTab === 'new' ? 'LabImport.leaveText' : 'Thresholds.unsavedConfirm')}
      confirmLabel={t(activeTab === 'new' ? 'LabImport.leave' : 'Thresholds.unsavedLeave')}
      cancelLabel={t(activeTab === 'new' ? 'LabImport.stay' : 'Thresholds.unsavedStay')}
      destructive
      onConfirm={confirmLeave}
      onCancel={() => setLeaving(null)}
    />
    </OlderMetricsProvider>
    </ThresholdsProvider>
    </AuthorsProvider>
    </ReportTemplatesProvider>
    </CustomMeasuresProvider>
    </OptionsProvider>
    </ProfileProvider>
    </MeasuresProvider>
    </ModulesProvider>
  );
}