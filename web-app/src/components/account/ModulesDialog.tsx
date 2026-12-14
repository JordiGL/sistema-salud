'use client';

import { useTranslations } from 'next-intl';
import { Bell, Download, FileText, LineChart, Router, SlidersHorizontal } from 'lucide-react';
import type { Account } from '@/lib/api';
import { MODULES, type AppModule } from '@/components/modules-provider';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

const ICONS: Record<AppModule, typeof Bell> = {
  alerts: Bell,
  exports: Download,
  report: FileText,
  thresholds: SlidersHorizontal,
  charts: LineChart,
  devices: Router,
};

/** Ventana «Módulos de …»: un interruptor por módulo, que se guarda al momento. */
export function ModulesDialog({
  account,
  onClose,
  onToggle,
}: {
  account: Account | null;
  onClose: () => void;
  onToggle: (account: Account, module: AppModule) => void;
}) {
  const t = useTranslations('Admin');

  return (
    <Dialog open={account !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent aria-describedby={undefined} className="max-w-md p-0 gap-0 flex max-h-[calc(100dvh-2rem)] flex-col overflow-hidden">
        {account && (
          <>
            <DialogHeader className="p-4 border-b border-border text-left">
              <DialogTitle>{t('modulesOf', { name: account.name || account.email })}</DialogTitle>
            </DialogHeader>
            <div className="min-h-0 overflow-y-auto overscroll-contain">
              <ul className="divide-y divide-border">
                {MODULES.map((module) => {
                  const Icon = ICONS[module];
                  const id = `module-${module}`;
                  return (
                    <li key={module} className="flex items-center gap-3 px-4 py-3">
                      <Icon size={18} className="text-muted-foreground shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p id={id} className="text-sm font-medium">
                          {t(`moduleNames.${module}`)}
                        </p>
                        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
                          {t(`moduleDescriptions.${module}`)}
                        </p>
                      </div>
                      <Switch
                        checked={account.modules.includes(module)}
                        onCheckedChange={() => onToggle(account, module)}
                        aria-labelledby={id}
                        aria-describedby={`${id}-hint`}
                      />
                    </li>
                  );
                })}
              </ul>
              <DialogFooter className="p-4">
                <Button type="button" onClick={onClose}>
                  {t('done')}
                </Button>
              </DialogFooter>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
