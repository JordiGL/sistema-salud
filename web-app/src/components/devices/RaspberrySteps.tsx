import { useTranslations } from 'next-intl';
import { BASE_ICONS } from './SoftwareStatus';
import { CopyBox, CopyButton } from './CopyBox';

/** Cómo se instala y enlaza una Raspberry: una orden que lo hace todo. La ESP32, en `Esp32Setup`. */
export function RaspberrySteps({ command, copied, onCopy }: { command: string; copied: string | null; onCopy: (text: string) => void }) {
  const t = useTranslations('Devices');
  const ts = useTranslations('Devices.software.pairing');
  const Icon = BASE_ICONS.raspberry;
  return (
    <section aria-label={ts('raspberry')} className="space-y-2 rounded-xl border border-border bg-muted/30 px-4 py-3">
      <h3 className="flex items-center gap-2 text-sm font-semibold">
        <Icon size={16} aria-hidden className="shrink-0 text-muted-foreground" /> {ts('raspberry')}
      </h3>
      <p className="text-sm text-muted-foreground">{ts('raspberryHint')}</p>
      <CopyBox>
        <code className="min-w-0 flex-1 break-all text-sm" data-testid="pairing-command">{command}</code>
        <CopyButton label={ts('copyRaspberry')} done={copied === command ? t('copied') : null} onClick={() => onCopy(command)} />
      </CopyBox>
    </section>
  );
}
