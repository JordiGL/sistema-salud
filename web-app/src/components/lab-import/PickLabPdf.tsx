'use client';

import { useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { FileUp, Loader2, LockKeyhole } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Input } from '@/components/ui/input';
import type { LabReport } from '@/lib/lab/parse';
import type { LabPdfProblem } from '@/lib/lab/pdf-text';

type Problem = LabPdfProblem | 'NO_RESULTS' | 'NOT_LOADED';

/** Elegir el PDF de un análisis y leerlo. Nada sale del dispositivo hasta que se repasa y se guarda. */
export function PickLabPdf({ onRead }: { onRead: (report: LabReport) => void }) {
  const t = useTranslations('LabImport');
  const input = useRef<HTMLInputElement>(null);
  const [reading, setReading] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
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
    setProblem(null);
    try {
      const { readLabPdf } = await import('@/lib/lab/read-pdf');
      const report = await readLabPdf(file, withPassword);
      closePassword();
      if (report.results.length) onRead(report);
      else setProblem('NO_RESULTS');
    } catch (error) {
      const found = (error as { problem?: LabPdfProblem }).problem;
      if (found === 'PASSWORD') {
        setLocked(file);
        setWrongPassword(withPassword !== undefined);
      } else {
        closePassword();
        // Sin `problem` no es el PDF: no se ha podido descargar el lector.
        setProblem(found ?? 'NOT_LOADED');
      }
    } finally {
      setReading(false);
    }
  };

  return (
    <div className="space-y-4 p-6">
      <p className="max-w-prose text-sm text-muted-foreground">{t('pickHint')}</p>
      {problem && (
        <p role="alert" className="max-w-prose text-sm font-medium text-metric-alert">
          {t(`problems.${problem}`)}
        </p>
      )}
      <div className="flex justify-end">
        <Button type="button" disabled={reading} onClick={() => input.current?.click()}>
          {reading ? <Loader2 className="animate-spin" /> : <FileUp />}
          {t(reading ? 'reading' : 'pick')}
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
      </div>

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
    </div>
  );
}
