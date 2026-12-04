'use client';

import { useTranslations } from 'next-intl';
import { RotateCcw, TriangleAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';

/** Pantalla si algo falla al mostrar una página: en lugar de quedarse en blanco, permite reintentar. */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useTranslations('ErrorPage');

  return (
    <main className="app-background min-h-screen flex items-center justify-center p-6 bg-background">
      <div className="max-w-md w-full text-center space-y-4 bg-card border border-border rounded-2xl shadow-sm p-8">
        <div className="mx-auto w-12 h-12 rounded-full bg-destructive/10 text-metric-alert flex items-center justify-center">
          <TriangleAlert size={22} />
        </div>
        <h1 className="text-lg font-semibold">{t('title')}</h1>
        <p className="text-sm text-muted-foreground">{t('description')}</p>
        {/* Código para encontrar el error en los logs del servidor */}
        {error.digest && <p className="text-xs text-muted-foreground/70 font-mono">{t('code', { code: error.digest })}</p>}
        <Button onClick={reset} className="gap-2">
          <RotateCcw size={16} /> {t('retry')}
        </Button>
      </div>
    </main>
  );
}
