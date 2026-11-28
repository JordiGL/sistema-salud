"use client";

import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useInstallPrompt } from "@/hooks/useInstallPrompt";
import { useTranslations } from "next-intl";

export function InstallPrompt() {
    const { isInstallable, promptInstall } = useInstallPrompt();
    const t = useTranslations();

    if (!isInstallable) return null;

    return (
        <Button
            variant="outline"
            size="icon"
            onClick={promptInstall}
            className="w-9 h-9 rounded-full border border-border bg-background shadow-sm hover:bg-muted transition-all text-muted-foreground hover:text-foreground"
            title={t('Dashboard.installApp')}
        >
            <Download size={16} />
            <span className="sr-only">{t('Dashboard.installApp')}</span>
        </Button>
    );
}
