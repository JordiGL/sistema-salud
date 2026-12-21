'use client';

import { useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Loader2, LockKeyhole } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Input } from '@/components/ui/input';
import type { LabReport } from '@/lib/lab/parse';
import type { LabPdfProblem } from '@/lib/lab/pdf-text';

type Problem = LabPdfProblem | 'NO_RESULTS' | 'NOT_LOADED';

/** Una hoja con «PDF» escrito: el único tipo de archivo que se admite. */
function PdfIcon() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="!size-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 9V4a2 2 0 0 1 2-2h8l4 4v3M15 2v4h4M5 19v1a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-1" />
      {/* Las letras, dibujadas: como texto contarían en el nombre del botón. */}
      <path d="M5.5 17v-6h1.7a1.6 1.6 0 0 1 0 3.2H5.5M10.500 11v6h.9a3 3 0 0 0 0-6zM16 17v-6h3M16 14h2.400" strokeWidth="1.7" />
    </svg>
  );
}

/** Botón «Subir un análisis», junto a «Nuevo registro»: abre directamente el selector de archivos y lee el PDF. Nada sale del dispositivo hasta que se repasa y se guarda. */
export function PickLabPdf({ onRead }: { onRead: (report: LabReport) => void }) {
  const t = useTranslations('LabImport');
  const input = useRef<HTMLInputElement>(null);
  const [reading, setReading] = useState(false);
  // Como aviso flotante: en la cabecera de la tabla no hay sitio para un texto.
  const fail = (problem: Problem) => toast.error(t(`problems.${problem}`));
  /** El archivo que pide contraseña, mientras se escribe. */
  const [locked, setLocked] = useState<File | null>(null);
  const [password, setPassword] = useState('');
  const [wrongPassword, setWrongPassword] = useState(false);

  const closePassword = () => {
    setLocked(null);
    setPassword('');
    setWrongPassword(false);
  };

  const read = async (file: File, withPassword?: string) => {
    setReading(true);
    try {
      const { readLabPdf } = await import('@/lib/lab/read-pdf');
      const report = await readLabPdf(file, withPassword);
      closePassword();
      if (report.results.length) onRead(report);
      else fail('NO_RESULTS');
    } catch (error) {
      const found = (error as { problem?: LabPdfProblem }).problem;
      if (found === 'PASSWORD') {
        setLocked(file);
        setWrongPassword(withPassword !== undefined);
      } else {
        closePassword();
        // Sin `problem` no es el PDF: no se ha podido descargar el lector.
        fail(found ?? 'NOT_LOADED');
      }
    } finally {
      setReading(false);
    }
  };

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        disabled={reading}
        onClick={() => input.current?.click()}
        aria-label={t('pick')}
        title={t('pick')}
        className="h-10 w-10 gap-2 rounded-lg border border-border bg-muted p-0 text-muted-foreground hover:text-foreground sm:w-auto sm:px-4"
      >
        {reading ? <Loader2 className="animate-spin" aria-hidden /> : <PdfIcon />}
        <span className="hidden sm:inline">{t(reading ? 'reading' : 'pick')}</span>
      </Button>
      <input
        ref={input}
        type="file"
        accept="application/pdf,.pdf"
        className="hidden"
        aria-label={t('pick')}
        onChange={(e) => {
          const file = e.target.files?.[0];
          // Vacío, para poder elegir otra vez el mismo.
          e.target.value = '';
          if (file) void read(file);
        }}
      />

      <ConfirmDialog
        open={locked !== null}
        asForm
        icon={reading ? <Loader2 size={22} className="animate-spin" /> : <LockKeyhole size={22} />}
        title={t('passwordTitle')}
        confirmLabel={t('open')}
        cancelLabel={t('cancel')}
        confirmDisabled={reading || !password}
        onConfirm={() => locked && void read(locked, password)}
        onCancel={closePassword}
      >
        <label className="sr-only" htmlFor="lab-pdf-password">{t('password')}</label>
        <Input
          id="lab-pdf-password"
          type="password"
          autoFocus
          autoComplete="off"
          placeholder={t('password')}
          value={password}
          aria-invalid={wrongPassword}
          aria-describedby={wrongPassword ? 'lab-pdf-password-error' : undefined}
          onChange={(e) => setPassword(e.target.value)}
        />
        {wrongPassword && (
          <p id="lab-pdf-password-error" role="alert" className="text-sm font-medium text-metric-alert">
            {t('wrongPassword')}
          </p>
        )}
      </ConfirmDialog>
    </>
  );
}
