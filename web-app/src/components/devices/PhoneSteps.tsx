import { useTranslations } from 'next-intl';
import { Smartphone, Tag } from 'lucide-react';
import { CopyBox, CopyButton } from './CopyBox';

/** La página que sirve la base en su propia red «Vitalai base». */
export const BASE_PAGE = 'http://10.42.0.1';

type Copying = { copied: string | null; onCopy: (text: string) => void };

const BLOCK = 'space-y-2 rounded-xl border border-border bg-muted/30 px-4 py-3';

function Copyable({ text, label, copied, onCopy }: Copying & { text: string; label: string }) {
  const t = useTranslations('Devices');
  return (
    <CopyBox>
      <code className="min-w-0 flex-1 break-all text-sm">{text}</code>
      <CopyButton label={label} done={copied === text ? t('copied') : null} onClick={() => onCopy(text)} />
    </CopyBox>
  );
}

/** Enlazar una placa con un móvil, sin cable: en la página que abre ella. Sin `password`, la de su etiqueta. */
export function PhoneSteps({ password, ...copying }: Copying & { password?: string }) {
  const t = useTranslations('Devices.software.phone');
  const rich = { b: (chunks: React.ReactNode) => <strong className="font-semibold">{chunks}</strong> };
  return (
    <section aria-label={t('title')} className={BLOCK}>
      <h3 className="flex items-center gap-2 text-sm font-semibold">
        <Smartphone size={16} aria-hidden className="shrink-0 text-muted-foreground" /> {t('title')}
      </h3>
      <p className="text-sm text-muted-foreground">{t('hint')}</p>
      <ol className="space-y-3 text-sm">
        <li className="space-y-2">
          <p>1. {t.rich(password ? 'join' : 'joinLabel', rich)}</p>
          {password && <Copyable text={password} label={t('copyPassword')} {...copying} />}
        </li>
        <li className="space-y-2">
          <p>2. {t('open')}</p>
          <Copyable text={BASE_PAGE} label={t('copyAddress')} {...copying} />
        </li>
        <li>3. {t.rich('write', rich)}</li>
      </ol>
    </section>
  );
}

/** Recién instalada: la contraseña de su red, para apuntarla en la caja. */
export function BoardLabel({ password, ...copying }: Copying & { password: string }) {
  const t = useTranslations('Devices.software.phone');
  return (
    <section aria-label={t('labelTitle')} className={BLOCK}>
      <h3 className="flex items-center gap-2 text-sm font-semibold">
        <Tag size={16} aria-hidden className="shrink-0 text-muted-foreground" /> {t('labelTitle')}
      </h3>
      <p className="text-sm text-muted-foreground">{t('labelHint')}</p>
      <Copyable text={password} label={t('copyPassword')} {...copying} />
    </section>
  );
}
