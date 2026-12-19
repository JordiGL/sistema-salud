"use client"

import * as React from "react"
import { useTranslations, useLocale } from 'next-intl';
import { useSwitchLocale } from '@/components/locale-provider';
import type { ProfileMeasure } from '@/lib/measures';
import { CHART_MEASURE } from '@/lib/measures';
import { useCustomMeasures } from '@/components/custom-measures-provider';
import { EXTRA_KEYS, type ExtraMeasure } from '@/lib/extra-measures';
import { ProfileSwitcher } from '@/components/profiles/ProfileSwitcher';
import {
    Menu, Activity, Heart, Scale, Droplets, TestTube, Droplet, Percent, Thermometer, Dumbbell, Waves, Flame, Ruler,
    LogOut, Settings, ClipboardList, ChevronDown, FlaskConical, PersonStanding,
} from 'lucide-react';

import { Button } from "@/components/ui/button";
import {
    Sheet,
    SheetContent,
    SheetTitle,
    SheetDescription,
    SheetTrigger,
} from "@/components/ui/sheet";
import { ModeToggle } from "@/components/mode-toggle";
import { InstallPrompt } from "@/components/install-prompt";
import type { DashboardTab } from '@/components/charts/chart-configs';
import { BrandLogo } from './BrandLogo';
import { useHasModule } from '@/components/modules-provider';
import { Collapse } from '@/components/ui/collapse';
import { Badge } from '@/components/ui/badge';
import { groupOf } from '@/lib/custom-measures';
import { GROUP_ORDER } from '@/lib/history-columns';
import { useClosedMenuGroups } from '@/lib/menu-groups';

interface SidebarProps {
    activeTab: DashboardTab;
    setActiveTab: (tab: DashboardTab) => void;
    onLogout: () => void;
    /** Medidas con algún registro: solo esas tienen gráfica en el menú. */
    chartMeasures: readonly ProfileMeasure[];
}

interface SidebarContentProps extends SidebarProps {
    onClose?: () => void;
}

const EXTRA_TAB_ICONS: Record<ExtraMeasure, typeof Activity> = {
    glucose: Droplet,
    hba1c: Percent,
    temperature: Thermometer,
    bodyFat: Scale,
    muscleMass: Dumbbell,
    bodyWater: Waves,
    basalMetabolism: Flame,
};

const GROUP_ICONS = { vitals: Activity, lab: FlaskConical, body: PersonStanding };

export function SidebarContent({ activeTab, setActiveTab, onLogout, onClose, chartMeasures }: SidebarContentProps) {
    const t = useTranslations();
    const locale = useLocale();
    const switchLocale = useSwitchLocale();

    const charts = useHasModule('charts');
    const { custom } = useCustomMeasures();
    const groupName = useTranslations('OptionLists.measures.groups');
    const [closed, setClosed] = useClosedMenuGroups();
    const historyTab = { label: t('Tabs.history') };
    // Sin el módulo de gráficas, o sin registros de una medida, no hay pantalla para ella.
    const measureTabs: { id: DashboardTab; label: string; icon: typeof Activity; measure: ProfileMeasure }[] = charts
        ? [
              ...([
                  { id: 'bp', label: t('Tabs.bp'), icon: Activity },
                  { id: 'pulse', label: t('Tabs.pulse'), icon: Heart },
                  { id: 'spo2', label: t('Tabs.spo2'), icon: Droplets },
                  { id: 'ca125', label: t('Tabs.ca125'), icon: TestTube },
                  { id: 'weight', label: t('Tabs.weight'), icon: Scale },
                  ...EXTRA_KEYS.map((key) => ({ id: key, label: t(`ExtraMeasures.${key}`), icon: EXTRA_TAB_ICONS[key] })),
              ] as const).map((tab) => ({ ...tab, measure: CHART_MEASURE[tab.id] as ProfileMeasure })),
              // Las medidas propias, tras las de serie.
              ...custom.filter((m) => !m.archived).map((m) => ({ id: m.key, label: m.name, icon: Ruler, measure: m.key })),
          ].filter((tab) => chartMeasures.includes(tab.measure))
        : [];
    // Los mismos grupos, y en el mismo orden, que las columnas de «Registros».
    const sections = GROUP_ORDER.map((id) => ({ id, tabs: measureTabs.filter((tab) => groupOf(tab.measure, custom) === id) }))
        .filter((section) => section.tabs.length > 0);

    const handleTabClick = (id: DashboardTab) => {
        setActiveTab(id);
        if (onClose) onClose();
    };

    const navButton = (tab: { id: DashboardTab; label: string; icon: typeof Activity }) => {
        const Icon = tab.icon;
        const isActive = activeTab === tab.id;
        return (
            <Button
                key={tab.id}
                variant="ghost"
                aria-current={isActive ? 'page' : undefined}
                className={`w-full justify-start gap-4 h-11 px-4 rounded-lg transition-all duration-200 ${isActive
                    ? "bg-muted-strong text-foreground font-semibold hover:bg-muted-strong"
                    : "text-muted-foreground hover:text-foreground hover:bg-hover"
                    }`}
                onClick={() => handleTabClick(tab.id)}
            >
                <Icon size={18} />
                {tab.label}
            </Button>
        );
    };

    return (
        <div className="flex flex-col h-full bg-card">
            {/* HEADER (en el panel móvil deja hueco a la derecha para la ✕ de cerrar) */}
            <div className={`p-6 border-b border-border ${onClose ? 'pr-14' : ''}`}>
                <div className="flex items-center gap-4">
                    <div className="flex-1 min-w-0">
                        <BrandLogo />
                    </div>

                    {/* Cerrar sesión */}
                    <Button
                        variant="outline"
                        size="icon"
                        className="w-9 h-9 shrink-0 rounded-md border border-border bg-background shadow-sm hover:bg-destructive/10 hover:border-destructive/30 group transition-all"
                        onClick={() => {
                            onLogout();
                            if (onClose) onClose();
                        }}
                        title={t('Dashboard.logout')}
                    >
                        <LogOut size={16} className="text-muted-foreground group-hover:text-destructive transition-colors" />
                        <span className="sr-only">{t('Dashboard.logout')}</span>
                    </Button>
                </div>
            </div>

            {/* BODY */}
            <div className="flex-1 overflow-y-auto py-8 px-6 space-y-8">

                {/* Perfil abierto (con más de uno). En el móvil se elige desde la cabecera. */}
                {!onClose && <ProfileSwitcher />}

                {/* Main Nav */}
                <div className="space-y-2">
                    <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-widest pl-1 mb-4">
                        {t('Sidebar.menu')}
                    </h4>

                    {/* «Registros» no se pliega, pero va con la misma caja que las cabeceras de grupo. */}
                    <Button
                        variant="ghost"
                        aria-current={activeTab === 'history' ? 'page' : undefined}
                        onClick={() => handleTabClick('history')}
                        className={`h-11 w-full justify-start gap-3 rounded-lg border border-border px-3 text-sm font-semibold text-foreground hover:bg-muted-strong hover:text-foreground ${activeTab === 'history' ? 'bg-muted-strong' : 'bg-muted'}`}
                    >
                        <ClipboardList size={18} />
                        {historyTab.label}
                    </Button>

                    {sections.map((section) => {
                        const open = !closed.includes(section.id);
                        // Plegado, el grupo de la pantalla abierta sigue destacado.
                        const active = !open && section.tabs.some((tab) => tab.id === activeTab);
                        const GroupIcon = GROUP_ICONS[section.id];
                        return (
                            <div key={section.id} className="overflow-clip rounded-lg border border-border">
                                <button
                                    type="button"
                                    aria-expanded={open}
                                    onClick={() => setClosed(open ? [...closed, section.id] : closed.filter((g) => g !== section.id))}
                                    className={`flex h-11 w-full cursor-pointer items-center gap-3 px-3 text-sm font-semibold text-foreground transition-colors hover:bg-muted-strong focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring ${active ? 'bg-muted-strong' : 'bg-muted'}`}
                                >
                                    <GroupIcon size={18} aria-hidden />
                                    <span className="flex-1 text-left">{groupName(section.id)}</span>
                                    {/* Fuera del nombre accesible: es cuántas pantallas hay dentro. */}
                                    <span aria-hidden><Badge className="bg-card">{section.tabs.length}</Badge></span>
                                    <ChevronDown size={16} aria-hidden className={`transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
                                </button>
                                <Collapse open={open}>
                                    <div className="space-y-1 border-t border-border p-1.5">{section.tabs.map(navButton)}</div>
                                </Collapse>
                            </div>
                        );
                    })}
                </div>
            </div>

            {/* FOOTER */}
            <div className="p-4 border-t border-border bg-muted/20 space-y-4">

                {/* Controls Row */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                    {/* Language */}
                    <div className="flex h-8.5 items-center gap-1 bg-background p-1 rounded-md shadow-sm border border-border" aria-label={t('Sidebar.lang')}>
                        <button type="button" onClick={() => switchLocale('es')} aria-pressed={locale === 'es'} className={`px-2.5 py-1 rounded-sm text-xs font-bold transition-all active:scale-[0.97] ${locale === 'es' ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground bg-muted/30 hover:bg-hover hover:text-foreground'}`}>ES</button>
                        <button type="button" onClick={() => switchLocale('ca')} aria-pressed={locale === 'ca'} className={`px-2.5 py-1 rounded-sm text-xs font-bold transition-all active:scale-[0.97] ${locale === 'ca' ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground bg-muted/30 hover:bg-hover hover:text-foreground'}`}>CA</button>
                    </div>

                    {/* Preferencias: instalar, tema y ajustes */}
                    <div className="flex items-center gap-1">
                        <InstallPrompt />
                        <ModeToggle />
                        {/* Ajustes */}
                        <Button
                            variant="outline"
                            size="icon"
                            aria-current={activeTab === 'settings' ? 'page' : undefined}
                            className={`w-9 h-9 rounded-md border shadow-sm transition-all ${activeTab === 'settings'
                                ? 'bg-primary text-primary-foreground border-primary hover:bg-primary/90 hover:text-primary-foreground'
                                : 'border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground'
                                }`}
                            onClick={() => handleTabClick('settings')}
                            title={t('Settings.title')}
                        >
                            <Settings size={16} />
                            <span className="sr-only">{t('Settings.title')}</span>
                        </Button>
                    </div>
                </div>

            </div>
        </div>
    );
}

export function Sidebar({ open, onOpenChange, ...props }: SidebarProps & { open: boolean; onOpenChange: (open: boolean) => void }) {
    const t = useTranslations();
    const setOpen = onOpenChange;

    return (
        <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
                <Button variant="outline" size="icon" className="shrink-0 lg:hidden">
                    <Menu className="h-5 w-5" />
                    <span className="sr-only">{t('Sidebar.toggleMenu')}</span>
                </Button>
            </SheetTrigger>

            <SheetContent side="left" className="w-[300px] sm:w-[350px] p-0 border-r border-border">
                <SheetTitle className="sr-only">{t('Sidebar.mainMenu')}</SheetTitle>
                <SheetDescription className="sr-only">{t('Sidebar.menuDescription')}</SheetDescription>
                <SidebarContent {...props} onClose={() => setOpen(false)} />
            </SheetContent>
        </Sheet>
    )
}
