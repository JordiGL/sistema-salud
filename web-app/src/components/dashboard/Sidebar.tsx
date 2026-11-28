"use client"

import * as React from "react"
import { useTranslations, useLocale } from 'next-intl';
import Link from 'next/link';
import { useSwitchLocale } from '@/components/locale-provider';
import {
    Menu, Activity, Heart, Scale, Droplets, TestTube,
    ShieldCheck, LogOut, Settings, ClipboardList,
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
import { APP_ROUTES } from '@/lib/constants';
import type { DashboardTab } from '@/components/charts/chart-configs';

interface SidebarProps {
    isAdmin: boolean;
    activeTab: DashboardTab;
    setActiveTab: (tab: DashboardTab) => void;
    onLogout: () => void;
}

interface SidebarContentProps extends SidebarProps {
    onClose?: () => void;
}

export function SidebarContent({ isAdmin, activeTab, setActiveTab, onLogout, onClose }: SidebarContentProps) {
    const t = useTranslations();
    const locale = useLocale();
    const switchLocale = useSwitchLocale();

    const tabs: { id: DashboardTab; label: string; icon: typeof Activity }[] = [
        { id: 'history', label: t('Tabs.history'), icon: ClipboardList },
        { id: 'bp', label: t('Tabs.bp'), icon: Activity },
        { id: 'pulse', label: t('Tabs.pulse'), icon: Heart },
        { id: 'weight', label: t('Tabs.weight'), icon: Scale },
        { id: 'spo2', label: t('Tabs.spo2'), icon: Droplets },
        { id: 'ca125', label: t('Tabs.ca125'), icon: TestTube },
    ];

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
                    ? "bg-secondary/80 text-foreground font-semibold shadow-sm ring-1 ring-border/50"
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
                    <div className="h-10 w-10 shrink-0 rounded-lg bg-primary flex items-center justify-center text-primary-foreground shadow-md">
                        <Activity size={20} className="stroke-[2.5]" />
                    </div>
                    <div className="text-left space-y-0.5 flex-1 min-w-0">
                        <span className="text-lg font-bold tracking-tight block">Vital.ai</span>
                        <div className="flex items-center gap-1.5">
                            {isAdmin ? (
                                <>
                                    <div className="w-2 h-2 rounded-full bg-metric-stable animate-pulse" />
                                    <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{t('HomePage.adminAccess')}</span>
                                </>
                            ) : (
                                <span className="text-xs text-muted-foreground">{t('Sidebar.guestUser')}</span>
                            )}
                        </div>
                    </div>

                    {/* Sesión: cerrar o iniciar */}
                    {isAdmin ? (
                        <Button
                            variant="outline"
                            size="icon"
                            className="w-9 h-9 shrink-0 rounded-full border border-border bg-background shadow-sm hover:bg-destructive/10 hover:border-destructive/30 group transition-all"
                            onClick={() => {
                                onLogout();
                                if (onClose) onClose();
                            }}
                            title={t('Dashboard.logout')}
                        >
                            <LogOut size={16} className="text-muted-foreground group-hover:text-destructive transition-colors" />
                            <span className="sr-only">{t('Dashboard.logout')}</span>
                        </Button>
                    ) : (
                        <Link
                            href={`/${locale}${APP_ROUTES.LOGIN}`}
                            title={t('Sidebar.login')}
                            onClick={() => { if (onClose) onClose(); }}
                        >
                            <Button
                                variant="outline"
                                size="icon"
                                className="w-9 h-9 rounded-full border border-border bg-background shadow-sm hover:bg-hover transition-all text-muted-foreground hover:text-foreground"
                            >
                                <ShieldCheck size={16} />
                                <span className="sr-only">{t('Sidebar.login')}</span>
                            </Button>
                        </Link>
                    )}
                </div>
            </div>

            {/* BODY */}
            <div className="flex-1 overflow-y-auto py-8 px-6 space-y-8">

                {/* Main Nav */}
                <div className="space-y-2">
                    <h4 className="text-xs font-semibold text-muted-foreground/70 uppercase tracking-widest pl-1 mb-4">
                        {t('Sidebar.menu')}
                    </h4>

                    {tabs.map(navButton)}
                </div>
            </div>

            {/* FOOTER */}
            <div className="p-4 border-t border-border bg-muted/20 space-y-4">

                {/* Controls Row */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                    {/* Language */}
                    <div className="flex h-8.5 items-center gap-1 bg-background p-1 rounded-full shadow-sm border border-border" aria-label={t('Sidebar.lang')}>
                        <button type="button" onClick={() => switchLocale('es')} aria-pressed={locale === 'es'} className={`px-2.5 py-1 rounded-full text-xs font-bold transition-all ${locale === 'es' ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground bg-muted/30 hover:bg-hover hover:text-foreground'}`}>ES</button>
                        <button type="button" onClick={() => switchLocale('ca')} aria-pressed={locale === 'ca'} className={`px-2.5 py-1 rounded-full text-xs font-bold transition-all ${locale === 'ca' ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground bg-muted/30 hover:bg-hover hover:text-foreground'}`}>CA</button>
                    </div>

                    {/* Preferencias: instalar, tema y ajustes */}
                    <div className="flex items-center gap-1">
                        <InstallPrompt />
                        <ModeToggle />
                        {/* Ajustes: solo con sesión iniciada */}
                        {isAdmin && (
                            <Button
                                variant="outline"
                                size="icon"
                                aria-current={activeTab === 'settings' ? 'page' : undefined}
                                className={`w-9 h-9 rounded-full border shadow-sm transition-all ${activeTab === 'settings'
                                    ? 'bg-primary text-primary-foreground border-primary hover:bg-primary/90 hover:text-primary-foreground'
                                    : 'border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground'
                                    }`}
                                onClick={() => handleTabClick('settings')}
                                title={t('Settings.title')}
                            >
                                <Settings size={16} />
                                <span className="sr-only">{t('Settings.title')}</span>
                            </Button>
                        )}
                    </div>
                </div>

            </div>
        </div>
    );
}

export function Sidebar(props: SidebarProps) {
    const t = useTranslations();
    const [open, setOpen] = React.useState(false);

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
