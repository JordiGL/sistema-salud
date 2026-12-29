import { useTranslations } from 'next-intl';
import { BASE_ICONS } from './SoftwareStatus';
import { CopyBox, CopyButton } from './CopyBox';

/** Cómo se enlaza cada placa (o solo `only`, si ya se sabe cuál es): el código vale para las dos. */
export function BoardSteps({ code, command, only, copied, onCopy }: {
  code: string;
  command: string;
  only?: 'raspberry' | 'esp32';
  copied: string | null;
  onCopy: (text: string) => void;
}) {
  const t = useTranslations('Devices');
  const ts = useTranslations('Devices.software.pairing');

  const order = (text: string, label: string, testId: string) => (
    <CopyBox>
      <code className="min-w-0 flex-1 break-all text-sm" data-testid={testId}>{text}</code>
      <CopyButton label={label} done={copied === text ? t('copied') : null} onClick={() => onCopy(text)} />
    </CopyBox>
  );

  const block = (kind: 'raspberry' | 'esp32', hint: string, children: React.ReactNode) => {
    const Icon = BASE_ICONS[kind];
    return (
      <section aria-label={ts(kind)} className="space-y-2 rounded-xl border border-border bg-muted/30 px-4 py-3">
        <h3 className="flex items-center gap-2 text-sm font-semibold">
          <Icon size={16} aria-hidden className="shrink-0 text-muted-foreground" /> {ts(kind)}
        </h3>
        <p className="text-sm text-muted-foreground">{hint}</p>
        {children}
      </section>
    );
  };

  return (
    <>
      {only !== 'esp32' && block('raspberry', ts('raspberryHint'), order(command, ts('copyRaspberry'), 'pairing-command'))}
      {only !== 'raspberry' && block(
        'esp32',
        ts('esp32Hint'),
        <ol className="list-inside list-decimal space-y-2 text-sm">
          <li>{ts.rich('esp32Wifi', { c: (chunks) => <code>{chunks}</code> })}</li>
          <li>
            {ts('esp32Pair')}
            <div className="mt-2">{order(`enlazar ${code}`, ts('copyEsp32'), 'pairing-esp32')}</div>
          </li>
        </ol>,
      )}
    </>
  );
}
