'use client';

import { Fragment, useEffect, useId, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { ChevronDown, FileText, ListChecks, ListX, Pencil, Plus, Search, Trash, TriangleAlert } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Collapse } from '@/components/ui/collapse';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useCustomMeasures } from '@/components/custom-measures-provider';
import { useMeasures } from '@/components/measures-provider';
import { useReportTemplates } from '@/components/report/report-templates-provider';
import { useShortMeasureName } from '@/hooks/useMeasureName';
import { useModalTarget } from '@/hooks/useModalTarget';
import { ApiError, reportTemplatesApi, type ReportTemplate } from '@/lib/api';
import { MEASURE_GROUPS, groupOf, type MeasureGroup } from '@/lib/custom-measures';
import { plainName } from '@/lib/lab/catalog';
import { SECTION_ORDER, sectionOf } from '@/lib/lab/sections';
import { isProfileMeasure, type ProfileMeasure } from '@/lib/measures';
import { SettingsCard, SettingsColumn, SettingsGrid, SettingsRows } from './settings-card';

const MAX_TEMPLATES = 20;
const MAX_NAME = 40;
const ERRORS = ['REPORT_LIMIT', 'REPORT_DUPLICATED', 'REPORT_NOT_FOUND'];

/** Lo que se está escribiendo; sin `id`, una nueva. */
interface Draft {
  id: string | null;
  name: string;
  measures: string[];
}
const BLANK: Draft = { id: null, name: '', measures: [] };

/** Una casilla por medida, en dos o tres columnas si caben los nombres. */
function MeasureChecks({ measures, chosen, nameOf, onToggle }: {
  measures: readonly ProfileMeasure[];
  chosen: readonly string[];
  nameOf: (measure: ProfileMeasure) => string;
  onToggle: (measure: ProfileMeasure) => void;
}) {
  return (
    <div className="@container">
    <div className="grid gap-x-2 gap-y-1 @[14rem]:grid-cols-2 @[28rem]:grid-cols-3 sm:gap-x-3">
      {measures.map((measure) => (
        <label key={measure} className="flex min-h-7 min-w-0 cursor-pointer items-center gap-2 text-sm">
          <input type="checkbox" className="h-4 w-4 shrink-0 accent-primary" checked={chosen.includes(measure)} onChange={() => onToggle(measure)} />
          <span className="min-w-0 break-words">{nameOf(measure)}</span>
        </label>
      ))}
    </div>
    </div>
  );
}

/** Formulario de una plantilla: su nombre y sus medidas, por grupos. */
function TemplateForm({ draft, title, busy, canCancel, onChange, onSave, onCancel }: {
  draft: Draft;
  title: string;
  busy: boolean;
  canCancel: boolean;
  onChange: (draft: Draft) => void;
  onSave: () => void;
  onCancel: () => void;
}) {
  const t = useTranslations('ReportTemplates');
  const tReport = useTranslations('Report');
  const tGroups = useTranslations('OptionLists.measures.groups');
  const tSections = useTranslations('LabImport.sections');
  const id = useId();
  const nameOf = useShortMeasureName();
  const { custom } = useCustomMeasures();
  const carried = useMeasures();
  const [query, setQuery] = useState('');
  // Abiertos, los grupos con alguna marcada.
  const [open, setOpen] = useState<readonly MeasureGroup[]>(() => MEASURE_GROUPS.filter((group) => draft.measures.some((m) => groupOf(m, custom) === group)));

  const wanted = plainName(query);
  const setMeasures = (measures: string[]) => onChange({ ...draft, measures });
  const toggle = (measure: ProfileMeasure) =>
    setMeasures(draft.measures.includes(measure) ? draft.measures.filter((m) => m !== measure) : [...draft.measures, measure]);

  const groups = MEASURE_GROUPS.map((group) => {
    const all = carried.filter((m) => groupOf(m, custom) === group);
    return { group, all, shown: all.filter((m) => plainName(nameOf(m)).includes(wanted)) };
  }).filter(({ shown }) => shown.length > 0);

  // Las que el perfil ya no lleva: se conservan, por si vuelven.
  const missing = draft.measures.filter((m): m is ProfileMeasure => isProfileMeasure(m) && !carried.includes(m)).map(nameOf).filter(Boolean);

  return (
    <SettingsCard icon={draft.id ? <Pencil size={18} /> : <Plus size={18} />} title={title}>
      <form
        className="@container space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          onSave();
        }}
      >
        <div className="space-y-2">
          <div className="grid items-end gap-x-4 gap-y-2 @[28rem]:grid-cols-2">
            <div className="min-w-0 space-y-2">
              <Label htmlFor={`${id}-name`}>{t('name')}</Label>
              <Input id={`${id}-name`} value={draft.name} maxLength={MAX_NAME} placeholder={t('namePlaceholder')} onChange={(e) => onChange({ ...draft, name: e.target.value })} />
            </div>
            <div className="relative min-w-0">
              <Search size={16} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="search"
                aria-label={t('search')}
                placeholder={t('search')}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                // Enter busca: no guarda la plantilla a medias.
                onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
                className="pl-9"
              />
            </div>
          </div>
          <div role="group" aria-label={t('measures')} className="space-y-2">
            {/* Con sitio, los tres botones en una fila y lo abierto debajo, a todo el ancho; si no, cada uno con lo suyo. */}
            <div className="grid @[30rem]:grid-cols-3 @[30rem]:gap-x-2">
              {groups.map(({ group, all, shown }) => {
                // Al buscar se ve todo lo encontrado, esté plegado o no.
                const expanded = wanted !== '' || open.includes(group);
                const complete = shown.every((m) => draft.measures.includes(m));
                const allLabel = tReport(complete ? 'clearAll' : 'selectAll');
                const selected = all.filter((m) => draft.measures.includes(m)).length;
                const checks = (measures: readonly ProfileMeasure[]) => <MeasureChecks measures={measures} chosen={draft.measures} nameOf={nameOf} onToggle={toggle} />;
                return (
                  <Fragment key={group}>
                    <button
                      type="button"
                      aria-expanded={expanded}
                      aria-controls={`${id}-${group}`}
                      disabled={wanted !== ''}
                      onClick={() => setOpen((list) => (list.includes(group) ? list.filter((g) => g !== group) : [...list, group]))}
                      className="flex min-h-11 min-w-0 items-center gap-1 rounded-lg border border-border bg-muted/30 px-2.5 text-left text-sm font-semibold transition-colors not-first:mt-2 aria-expanded:rounded-b-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring @[30rem]:not-first:mt-0 @[30rem]:aria-expanded:rounded-b-lg @[30rem]:aria-expanded:bg-muted @[36rem]:gap-2 @[36rem]:px-3"
                    >
                      <span className="min-w-0 flex-1">{tGroups(group)}</span>
                      {selected > 0 && (
                        <Badge tone="count">
                          <span aria-hidden>{selected}</span>
                          <span className="sr-only">{tReport('selected', { selected, total: all.length })}</span>
                        </Badge>
                      )}
                      <ChevronDown size={16} aria-hidden className={`shrink-0 text-muted-foreground transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`} />
                    </button>
                    <div id={`${id}-${group}`} role="group" aria-label={tGroups(group)} className="min-w-0 @[30rem]:order-1 @[30rem]:col-span-3">
                      <Collapse open={expanded}>
                        <div className="@[30rem]:pt-2">
                          <div className="flex flex-col gap-3 rounded-b-lg border border-t-0 border-border bg-muted/30 px-3 py-3 sm:px-4 @[30rem]:rounded-lg @[30rem]:border-t">
                            <div className="order-last flex items-center justify-end gap-2 @[30rem]:order-none">
                              <p className="hidden min-w-0 flex-1 text-sm font-semibold @[30rem]:block">{tGroups(group)}</p>
                              <Button
                                type="button"
                                variant="outline"
                                size="icon"
                                className="h-9 w-9"
                                aria-label={`${allLabel}: ${tGroups(group)}`}
                                title={allLabel}
                                onClick={() => {
                                  const rest = draft.measures.filter((m) => !(shown as readonly string[]).includes(m));
                                  setMeasures(complete ? rest : [...rest, ...shown]);
                                }}
                              >
                                {complete ? <ListX aria-hidden /> : <ListChecks aria-hidden />}
                              </Button>
                            </div>
                            {group === 'lab'
                              ? SECTION_ORDER.map((section) => {
                                  const measures = shown.filter((m) => sectionOf(m, nameOf(m)) === section);
                                  if (!measures.length) return null;
                                  const label = section === 'other' ? t('otherTests') : section === 'blood' ? t('blood') : tSections(section);
                                  return (
                                    <div key={section} role="group" aria-label={label} className="space-y-1">
                                      <p className="text-xs font-semibold text-muted-foreground">{label}</p>
                                      {checks(measures)}
                                    </div>
                                  );
                                })
                              : checks(shown)}
                          </div>
                        </div>
                      </Collapse>
                    </div>
                  </Fragment>
                );
              })}
            </div>
            {groups.length === 0 && <p className="text-sm text-muted-foreground">{t('noResults')}</p>}
            {missing.length > 0 && <p className="text-xs text-muted-foreground">{t('notCarried', { names: missing.join(', ') })}</p>}
          </div>
        </div>
        <div className="flex justify-end gap-2">
          {canCancel && <Button type="button" variant="outline" onClick={onCancel}>{t('cancel')}</Button>}
          <Button type="submit" disabled={busy || !draft.name.trim() || draft.measures.length === 0}>{t('save')}</Button>
        </div>
      </form>
    </SettingsCard>
  );
}

/** Pestaña «Informe»: las plantillas que se eligen al generar un informe (MEJORAS-32). */
export function ReportsSettings({ onDirtyChange }: { onDirtyChange?: (dirty: boolean) => void }) {
  const t = useTranslations('ReportTemplates');
  const tThresholds = useTranslations('Thresholds');
  const tGroups = useTranslations('OptionLists.measures.groups');
  const { custom } = useCustomMeasures();
  const { templates, status, change } = useReportTemplates();
  // `saved`: cómo estaba al abrirla, para saber si ha cambiado. `key`: cada vez, un formulario nuevo.
  const [editing, setEditing] = useState({ key: 0, saved: BLANK, draft: BLANK });
  const [busy, setBusy] = useState(false);
  const deleting = useModalTarget<ReportTemplate>();
  const leaving = useModalTarget<{ draft: Draft; opener: HTMLElement }>();
  const formRef = useRef<HTMLDivElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);

  const content = (draft: Draft) => JSON.stringify([draft.name.trim(), [...draft.measures].sort()]);
  const dirty = content(editing.draft) !== content(editing.saved);

  useEffect(() => {
    onDirtyChange?.(dirty);
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty, onDirtyChange]);
  useEffect(() => () => onDirtyChange?.(false), [onDirtyChange]);

  // En el móvil el formulario está debajo de la lista: al tocar un lápiz se lleva hasta él.
  const formKey = editing.key;
  useEffect(() => {
    if (!openerRef.current) return;
    formRef.current?.focus({ preventScroll: true });
    formRef.current?.scrollIntoView?.({ block: 'nearest' });
  }, [formKey]);

  const show = (draft: Draft, opener: HTMLElement | null) => {
    openerRef.current = opener;
    setEditing((current) => ({ key: current.key + 1, saved: draft, draft }));
  };
  const open = (draft: Draft, opener: HTMLElement) => {
    if (dirty) leaving.show({ draft, opener });
    else show(draft, opener);
  };
  // Vuelve a uno vacío, para crear otra.
  const reset = () => {
    const opener = openerRef.current;
    show(BLANK, null);
    if (opener?.isConnected) opener.focus();
    else formRef.current?.focus({ preventScroll: true });
  };

  const fail = (error: unknown) => {
    const code = error instanceof ApiError ? error.message : '';
    toast.error(ERRORS.includes(code) ? t(`errors.${code}`) : t('errors.generic'));
    return code;
  };
  const drop = (id: string) => change((list) => list.filter((item) => item.id !== id));

  const save = async () => {
    if (busy) return;
    const { id, name, measures } = editing.draft;
    setBusy(true);
    try {
      const data = { name: name.trim(), measures };
      const saved = id ? await reportTemplatesApi.update(id, data) : await reportTemplatesApi.add(data);
      change((list) => (id ? list.map((item) => (item.id === id ? saved : item)) : [...list, saved]));
      toast.success(t('saved'));
      reset();
    } catch (error) {
      // La ha borrado otra persona: lo escrito se queda, como una nueva.
      if (fail(error) === 'REPORT_NOT_FOUND' && id) {
        drop(id);
        setEditing((current) => ({ ...current, saved: BLANK, draft: { ...current.draft, id: null } }));
      }
    } finally {
      setBusy(false);
    }
  };

  const remove = async (template: ReportTemplate) => {
    deleting.close();
    try {
      await reportTemplatesApi.remove(template.id);
    } catch (error) {
      if (!(error instanceof ApiError && error.message === 'REPORT_NOT_FOUND')) {
        fail(error);
        return;
      }
    }
    drop(template.id);
    if (editing.draft.id === template.id) show(BLANK, null);
  };

  const groupNames = (measures: readonly string[]) =>
    MEASURE_GROUPS.filter((group) => measures.some((m) => groupOf(m, custom) === group)).map((group) => tGroups(group)).join(', ');

  const showForm = status === 'ready' && (editing.draft.id !== null || templates.length < MAX_TEMPLATES);
  return (
    <>
      <SettingsGrid narrowFirst>
        <SettingsColumn>
          <SettingsCard icon={<FileText size={18} />} title={t('title')} description={t('description')}>
            {templates.length > 0 && (
              <SettingsRows>
                {templates.map((template) => (
                  <div key={template.id} className={`flex items-center gap-1 py-2 pl-4 pr-2 first:rounded-t-xl last:rounded-b-xl ${editing.draft.id === template.id ? 'bg-muted' : ''}`}>
                    <div className="min-w-0 flex-1">
                      <p className="break-words text-sm font-semibold">{template.name}</p>
                      <p className="text-xs text-muted-foreground">{t('count', { count: template.measures.length })} · {groupNames(template.measures)}</p>
                    </div>
                    <Button type="button" variant="ghost" size="icon" className="h-9 w-9 shrink-0" aria-label={t('edit', { name: template.name })} title={t('edit', { name: template.name })} onClick={(e) => open(template, e.currentTarget)}>
                      <Pencil size={16} />
                    </Button>
                    <Button type="button" variant="outline" size="icon" className="h-9 w-9 shrink-0 text-destructive hover:text-destructive" aria-label={t('delete', { name: template.name })} title={t('delete', { name: template.name })} onClick={() => deleting.show(template)}>
                      <Trash size={16} />
                    </Button>
                  </div>
                ))}
              </SettingsRows>
            )}
            {status === 'ready' && templates.length === 0 && <p className="text-sm text-muted-foreground">{t('empty')}</p>}
            {status === 'error' && <p role="alert" className="text-sm text-muted-foreground">{t('loadError')}</p>}
            {templates.length >= MAX_TEMPLATES && <p className="text-sm text-muted-foreground">{t('errors.REPORT_LIMIT')}</p>}
          </SettingsCard>
        </SettingsColumn>
        {showForm && (
          <div ref={formRef} tabIndex={-1} className="min-w-0 scroll-mt-20 outline-none">
            <TemplateForm
              key={editing.key}
              draft={editing.draft}
              title={editing.draft.id ? t('editTitle', { name: editing.saved.name }) : t('new')}
              busy={busy}
              canCancel={editing.draft.id !== null || dirty}
              onChange={(draft) => setEditing((current) => ({ ...current, draft }))}
              onSave={() => void save()}
              onCancel={reset}
            />
          </div>
        )}
      </SettingsGrid>

      <ConfirmDialog
        open={deleting.isOpen}
        icon={<Trash size={22} />}
        title={t('deleteTitle', { name: deleting.target?.name ?? '' })}
        description={t('deleteText')}
        confirmLabel={t('deleteConfirm')}
        cancelLabel={t('cancel')}
        destructive
        onConfirm={() => deleting.target && void remove(deleting.target)}
        onCancel={deleting.close}
      />
      {/* Abrir otra con cambios sin guardar. */}
      <ConfirmDialog
        open={leaving.isOpen}
        icon={<TriangleAlert size={22} />}
        title={tThresholds('unsavedTitle')}
        description={tThresholds('unsavedConfirm')}
        confirmLabel={tThresholds('unsavedLeave')}
        cancelLabel={tThresholds('unsavedStay')}
        destructive
        onConfirm={() => {
          leaving.close();
          if (leaving.target) show(leaving.target.draft, leaving.target.opener);
        }}
        onCancel={leaving.close}
      />
    </>
  );
}
