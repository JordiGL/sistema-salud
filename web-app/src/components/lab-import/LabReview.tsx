'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { ChevronDown, FileText, Loader2, WifiOff } from 'lucide-react';
import { useCustomMeasures } from '@/components/custom-measures-provider';
import { useSetMeasures } from '@/components/measures-provider';
import { useCurrentProfile, useProfiles } from '@/components/profiles/profile-context';
import { abilityFor } from '@/components/profiles/use-ability';
import { useSwitchProfile } from '@/components/profiles/use-switch-profile';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Collapse } from '@/components/ui/collapse';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ApiError, labResultsApi, measuresApi } from '@/lib/api';
import { fromAppDateTime, toAppDateTime } from '@/lib/app-time';
import { newClientId } from '@/lib/client-id';
import { inLocale } from '@/lib/custom-measures';
import { LAB_SECTIONS } from '@/lib/lab/catalog';
import { matchReport, type SkippedResult } from '@/lib/lab/match';
import type { LabReport } from '@/lib/lab/parse';
import { reviewRow, roomLeft, savedOnDay, toLabResults, type RowEdit } from '@/lib/lab/review';
import type { DataChange } from '@/types/metrics';
import { LabResultRow } from './LabResultRow';
import { useProfileData } from './use-profile-data';

const ERRORS = ['MEASURE_LIMIT', 'MEASURE_DUPLICATED', 'OWNER_ONLY', 'DATE_IN_FUTURE'] as const;
const LABEL = 'text-xs font-medium text-muted-foreground';
/** Caja de filas, la del segundo nivel de BLOQUES.md. */
const BOX = 'overflow-hidden rounded-lg border border-border bg-muted/30';

/**
 * Repasar un análisis leído de un PDF (MEJORAS-29): de quién y de cuándo es, lo que ya se lleva,
 * lo nuevo y lo que no se ha podido leer. Solo se guarda lo marcado, y al pulsar «Guardar».
 */
export function LabReview({ report, onClose, onSaved, onDirtyChange }: {
  report: LabReport;
  /** Volver sin guardar. */
  onClose: () => void;
  onSaved: (...changes: DataChange[]) => void;
  /** Hay algo repasado que se perdería al salir. */
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const t = useTranslations('LabImport');
  const locale = useLocale() === 'ca' ? 'ca' : 'es';
  const format = useFormatter();
  const setMeasures = useSetMeasures();
  const id = useId();
  const { setCustom } = useCustomMeasures();

  const current = useCurrentProfile();
  const profiles = useProfiles().filter((profile) => abilityFor(profile.role).can('create', 'Metric'));
  const switchProfile = useSwitchProfile();
  const [profileId, setProfileId] = useState(current?.id);
  const profile = profiles.find((p) => p.id === profileId) ?? current;
  const { data, failed, retry } = useProfileData(profileId);

  // Si la de la muestra viene en blanco, la de llegada al laboratorio y si no, el día del informe (sin su
  // hora, que no es la de la muestra), diciéndolo debajo. Con varias, ninguna.
  const suggested = report.sampledAt ?? (report.sampleDates.length ? null : report.receivedAt ?? report.reportedAt?.slice(0, 10) ?? null);
  const [sampleDate = '', sampleTime = ''] = suggested?.split('T') ?? [];
  const [date, setDate] = useState(sampleDate);
  const [time, setTime] = useState(sampleTime);
  const [addEvent, setAddEvent] = useState(true);
  const [edits, setEdits] = useState<Record<number, RowEdit>>({});
  const [saving, setSaving] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  // El mismo en los reintentos: si se guardó y la respuesta no llegó, no se duplica.
  const [clientId] = useState(newClientId);
  // Para no dejar poner una fecha futura; la API lo vuelve a mirar al guardar.
  const [openedAt] = useState(() => Date.now());

  const [dirty, setDirty] = useState(false);
  const touch = () => {
    setDirty(true);
    setError(null);
  };
  useEffect(() => onDirtyChange?.(dirty), [dirty, onDirtyChange]);
  useEffect(() => () => onDirtyChange?.(false), [onDirtyChange]);

  // Se llega desde abajo de otra pantalla: se empieza por el principio, también con lector de pantalla.
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    window.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
  }, []);

  const isOwner = abilityFor(profile?.role ?? 'owner').can('update', 'Measures');
  const matched = useMemo(
    () => data && matchReport(report, { measures: data.measures, custom: inLocale(data.custom, locale), isOwner }, locale),
    [data, report, isOwner, locale],
  );
  const savedValue = useMemo(() => savedOnDay(data?.metrics ?? [], date), [data, date]);
  const review = (rows: Parameters<typeof reviewRow>[0][] = []) => rows.map((row) => reviewRow(row, edits[row.index], savedValue));
  const carried = review(matched?.carried);
  const fresh = review(matched?.fresh);
  const all = [...carried, ...fresh];
  const marked = all.filter((r) => r.checked);
  const room = roomLeft(all, data?.custom ?? []);

  const when = date ? fromAppDateTime(date, time) : null;
  const dateError = when === null ? 'missing' : Date.parse(when) > openedAt ? 'future' : null;
  const hasEvent = Boolean(date) && (data?.events ?? []).some((e) => e.type === 'BLOOD_TEST' && toAppDateTime(e.date).date === date);
  // Que falte la fecha se dice de entrada; las demás cosas salen junto a su campo.
  const missing = report.sampleDates.length ? 'several' : report.receivedAt ? 'received' : report.reportedAt ? 'report' : 'none';
  const dateNote = !report.sampledAt ? missing : sampleTime ? null : 'noTime';

  const edit = (index: number) => (change: RowEdit) => {
    touch();
    setEdits((before) => ({ ...before, [index]: { ...before[index], ...change } }));
  };
  const changeProfile = (next: string) => {
    touch();
    setProfileId(next);
    // Cada perfil lleva sus medidas: lo marcado se decide otra vez; lo corregido se conserva.
    setEdits((before) => Object.fromEntries(Object.entries(before).map(([index, before]) => [index, { ...before, checked: undefined }])));
  };

  const save = async () => {
    if (!profileId || when === null || dateError || marked.some((r) => r.error)) {
      setShowErrors(true);
      setError('CHECK');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const saved = await labResultsApi.save(profileId, { takenAt: when, results: toLabResults(all), event: addEvent && !hasEvent, clientId });
      toast.success(t('saved', { count: marked.length }));
      onDirtyChange?.(false);
      if (profileId !== current?.id) {
        // Guardado en otro perfil: se abre ese, en sus registros.
        onSaved();
        switchProfile(profileId);
        return;
      }
      setCustom(saved.customMeasures);
      onSaved({ kind: 'metric', saved: saved.metric }, ...(saved.event ? [{ kind: 'event' as const, saved: saved.event }] : []));
      // Lo importado puede activar o crear medidas.
      if (marked.some((r) => r.row.change !== 'none')) measuresApi.get(profileId).then(setMeasures, () => undefined);
    } catch (err) {
      setSaving(false);
      const code = err instanceof ApiError ? err.message : '';
      if (code === 'MEASURE_DUPLICATED') retry();
      if (err instanceof ApiError && (err.status === 0 || err.status === 502)) setError('OFFLINE');
      else setError((ERRORS as readonly string[]).includes(code) ? code : 'GENERIC');
    }
  };

  const list = (rows: typeof all) => (
    <ul className="divide-y divide-border">
      {rows.map((r) => (
        <LabResultRow key={r.row.index} reviewed={r} onChange={edit(r.row.index)} />
      ))}
    </ul>
  );

  return (
    // Como Historial: una sola tarjeta, con su cabecera gris y el pie pegado abajo mientras se baja.
    <section aria-labelledby={`${id}-title`} className="animate-in fade-in rounded-2xl border border-border bg-card shadow-sm duration-200">
      {/* El título ya está arriba («Nuevo registro»): este es para el lector de pantalla, que empieza aquí. */}
      <h2 ref={heading} id={`${id}-title`} tabIndex={-1} className="sr-only">{t('title')}</h2>

      <div className="space-y-2.5 rounded-t-2xl border-b border-border bg-muted/30 px-4 py-3">
        <div className="flex flex-wrap items-end gap-3">
          {profiles.length > 1 && (
            <div className="space-y-1">
              <label htmlFor={`${id}-profile`} className={LABEL}>{t('profile')}</label>
              <Select value={profileId} onValueChange={changeProfile} disabled={saving}>
                <SelectTrigger id={`${id}-profile`} className="w-48 max-w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {profiles.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          )}
          <div className="space-y-1">
            <label htmlFor={`${id}-date`} className={LABEL}>{t('date')}</label>
            <Input
              id={`${id}-date`}
              type="date"
              value={date}
              max={toAppDateTime(new Date()).date}
              onChange={(e) => { touch(); setDate(e.target.value); }}
              aria-invalid={showErrors && dateError !== null}
              aria-describedby={dateNote || dateError ? `${id}-date-note` : undefined}
              className="w-38 bg-background sm:w-42"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor={`${id}-time`} className={LABEL}>{t('time')}</label>
            <Input id={`${id}-time`} type="time" value={time} onChange={(e) => { touch(); setTime(e.target.value); }} className="w-32 bg-background sm:w-34" />
          </div>
          {hasEvent ? (
            <p className="flex min-h-10 items-center text-sm text-muted-foreground">{t('hasEvent')}</p>
          ) : (
            <label className="flex min-h-10 w-fit cursor-pointer items-center gap-2.5 text-sm">
              <input type="checkbox" className="h-5 w-5 shrink-0 accent-primary" checked={addEvent} onChange={(e) => { touch(); setAddEvent(e.target.checked); }} />
              {t('addEvent')}
            </label>
          )}
          <p className="ml-auto flex min-h-10 items-center gap-1.5 text-sm text-muted-foreground">
            <FileText size={15} aria-hidden />
            {t('readCount', { count: report.results.filter((r) => r.value !== null).length })}
          </p>
        </div>
        {(dateNote || dateError === 'future') && (
          <p id={`${id}-date-note`} className="text-sm font-medium text-metric-warning">
            {dateError === 'future' ? t('dateFuture') : t(`dateNotes.${dateNote as NonNullable<typeof dateNote>}`, {
              dates: report.sampleDates.map((d) => d.replace('T', ' ')).join(', '),
              report: report.reportedAt ? format.dateTime(new Date(`${report.reportedAt.slice(0, 10)}T00:00Z`), { dateStyle: 'long', timeZone: 'UTC' }) : '',
            })}
          </p>
        )}
      </div>

      <div className="space-y-4 p-4">
        {failed && (
          <div role="status" className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-muted px-4 py-3 text-sm text-muted-foreground">
            <WifiOff size={16} aria-hidden />
            <span className="min-w-0 flex-1 basis-60">{t('notLoaded')}</span>
            <Button type="button" variant="outline" size="sm" className="ml-auto" onClick={retry}>{t('retry')}</Button>
          </div>
        )}
        {!matched && !failed && (
          <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 size={16} className="animate-spin" aria-hidden /> {t('comparing')}
          </p>
        )}

        {carried.length > 0 && (
          <div className="space-y-2">
            <h3 className="flex items-center gap-2 text-sm font-semibold">{t('carried')} <Badge tone="primary">{carried.length}</Badge></h3>
            <div className={BOX}>{list(carried)}</div>
          </div>
        )}

        {fresh.length > 0 && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <h3 className="flex items-center gap-2 text-sm font-semibold">{t('fresh')} <Badge tone="primary">{fresh.length}</Badge></h3>
              <p className="text-sm text-muted-foreground">{t('freshHint')}</p>
            </div>
            {/* Entre apartados, la misma separación que entre los demás bloques. */}
            <div className="space-y-4">
              {LAB_SECTIONS.map((section) => {
                const rows = fresh.filter((r) => r.row.section === section);
                return rows.length > 0 && (
                  <div key={section} className={BOX}>
                    <h4 className="border-b border-border px-3 py-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground sm:px-4">{t(`sections.${section}`)}</h4>
                    {list(rows)}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {matched && matched.skipped.length > 0 && <Skipped results={matched.skipped} startOpen={all.length === 0} />}
      </div>

      {/* Siempre a mano: la lista es larga. */}
      <div className="sticky bottom-0 z-20 space-y-2 rounded-b-2xl border-t border-border bg-card px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
        {room < 0 && (
          <p role="alert" className="text-right text-sm font-medium text-metric-alert">{t('limit', { count: -room })}</p>
        )}
        {error && (
          <p role="alert" className="text-right text-sm font-medium text-metric-alert">{t(`errors.${error}`)}</p>
        )}
        <div className="flex flex-wrap items-center justify-end gap-2">
          {all.length > 0 && <Badge tone="primary" className="mr-auto max-sm:hidden">{t('marked', { marked: marked.length, total: all.length })}</Badge>}
          <Button type="button" variant="outline" disabled={saving} onClick={() => (dirty ? setLeaving(true) : onClose())}>{t('cancel')}</Button>
          <Button type="button" disabled={saving || failed || !matched || !marked.length || room < 0} onClick={() => void save()}>
            {saving && <Loader2 className="animate-spin" />}
            {t('save', { count: marked.length })}
          </Button>
        </div>
      </div>

      <ConfirmDialog
        open={leaving}
        // Sin su entrada en el historial: al salir se vuelve con «atrás», y se quedaría en ella.
        closeOnBack={false}
        icon={<FileText size={22} />}
        title={t('leaveTitle')}
        description={t('leaveText')}
        confirmLabel={t('leave')}
        cancelLabel={t('stay')}
        destructive
        onConfirm={onClose}
        onCancel={() => setLeaving(false)}
      />
    </section>
  );
}

/** Lo que no se puede guardar, tal como sale en el PDF: plegado, para que no pase desapercibido. */
function Skipped({ results, startOpen }: { results: SkippedResult[]; startOpen: boolean }) {
  const t = useTranslations('LabImport');
  const id = useId();
  const [open, setOpen] = useState(startOpen);
  return (
    <div className={BOX}>
      <h3>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen(!open)}
          className="flex min-h-11 w-full items-center gap-3 px-3 py-2 text-left text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:px-4"
        >
          <span className="min-w-0 flex-1">{t('skippedTitle')}</span>
          <Badge tone="primary">{results.length}</Badge>
          <ChevronDown size={18} aria-hidden className={`shrink-0 text-muted-foreground transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
        </button>
      </h3>
      <div id={id}>
        <Collapse open={open}>
          <ul className="divide-y divide-border border-t border-border">
            {results.map(({ name, raw, unit, reason }, index) => (
              <li key={index} className="space-y-0.5 px-3 py-3 sm:px-4">
                <p className="break-words text-sm font-medium">
                  {name} {reason !== 'empty' && <span className="font-normal tabular-nums text-muted-foreground">{raw} {unit}</span>}
                </p>
                <p className="text-xs text-muted-foreground">{t(`skipped.${reason}`, { raw })}</p>
              </li>
            ))}
          </ul>
        </Collapse>
      </div>
    </div>
  );
}
