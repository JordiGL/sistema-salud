'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { ChevronDown, FileText, Pencil, Plus, Search, Trash, TriangleAlert } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Collapse } from '@/components/ui/collapse';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Input } from '@/components/ui/input';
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
const LABEL = 'text-xs font-bold text-muted-foreground uppercase tracking-wider';

/** Lo que se está escribiendo; sin `id`, una nueva. */
interface Draft {
  id: string | null;
  name: string;
  measures: string[];
}
const BLANK: Draft = { id: null, name: '', measures: [] };

/** Una casilla por medida, en dos columnas si caben los nombres. */
function MeasureChecks({ measures, chosen, nameOf, onToggle }: {
  measures: readonly ProfileMeasure[];
  chosen: readonly string[];
  nameOf: (measure: ProfileMeasure) => string;
  onToggle: (measure: ProfileMeasure) => void;
}) {
  return (
    <div className="@container">
    <div className="grid gap-x-2 gap-y-1 @[14rem]:grid-cols-2 sm:gap-x-3">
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
function TemplateForm({ draft, title, busy, onChange, onSave, onCancel }: {
  draft: Draft;
  title: string;
  busy: boolean;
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
  const [open, setOpen] = useState<readonly MeasureGroup[]>(() => {
    const used = MEASURE_GROUPS.filter((group) => draft.measures.some((m) => groupOf(m, custom) === group));
    return used.length ? used : ['vitals'];
  });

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
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          onSave();
        }}
      >
        <div className="space-y-2">
          <label htmlFor={`${id}-name`} className={LABEL}>{t('name')}</label>
          <Input id={`${id}-name`} value={draft.name} maxLength={MAX_NAME} placeholder={t('namePlaceholder')} onChange={(e) => onChange({ ...draft, name: e.target.value })} />
        </div>
        <div role="group" aria-labelledby={`${id}-measures`} className="space-y-2">
          <div className="flex items-center gap-2">
            <p id={`${id}-measures`} className={LABEL}>{t('measures')}</p>
            <Badge tone="count">{tReport('selected', { selected: carried.filter((m) => draft.measures.includes(m)).length, total: carried.length })}</Badge>
          </div>
          <div className="relative">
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
          {groups.map(({ group, all, shown }) => {
            // Al buscar se ve todo lo encontrado, esté plegado o no.
            const expanded = wanted !== '' || open.includes(group);
            const complete = shown.every((m) => draft.measures.includes(m));
            const allLabel = tReport(complete ? 'clearAll' : 'selectAll');
            const checks = (measures: readonly ProfileMeasure[]) => <MeasureChecks measures={measures} chosen={draft.measures} nameOf={nameOf} onToggle={toggle} />;
            return (
              <div key={group} role="group" aria-label={tGroups(group)} className="overflow-hidden rounded-lg border border-border bg-muted/30">
                <button
                  type="button"
                  aria-expanded={expanded}
                  disabled={wanted !== ''}
                  onClick={() => setOpen((list) => (list.includes(group) ? list.filter((g) => g !== group) : [...list, group]))}
                  className="flex min-h-11 w-full items-center gap-2 px-3 text-left sm:px-4 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                >
                  <span className="min-w-0 flex-1">{tGroups(group)}</span>
                  <Badge tone="count">{tReport('selected', { selected: all.filter((m) => draft.measures.includes(m)).length, total: all.length })}</Badge>
                  <ChevronDown size={16} aria-hidden className={`shrink-0 text-muted-foreground transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`} />
                </button>
                <Collapse open={expanded}>
                  <div className="space-y-3 border-t border-border px-3 py-3 sm:px-4">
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
                    <div className="flex justify-end">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        aria-label={`${allLabel}: ${tGroups(group)}`}
                        onClick={() => {
                          const rest = draft.measures.filter((m) => !(shown as readonly string[]).includes(m));
                          setMeasures(complete ? rest : [...rest, ...shown]);
                        }}
                      >
                        {allLabel}
                      </Button>
                    </div>
                  </div>
                </Collapse>
              </div>
            );
          })}
          {groups.length === 0 && <p className="text-sm text-muted-foreground">{t('noResults')}</p>}
          {missing.length > 0 && <p className="text-xs text-muted-foreground">{t('notCarried', { names: missing.join(', ') })}</p>}
        </div>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onCancel}>{t('cancel')}</Button>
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
  const [editing, setEditing] = useState<{ key: number; saved: Draft; draft: Draft } | null>(null);
  const [busy, setBusy] = useState(false);
  const deleting = useModalTarget<ReportTemplate>();
  const leaving = useModalTarget<Draft>();
  const formRef = useRef<HTMLDivElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);

  const content = (draft: Draft) => JSON.stringify([draft.name.trim(), [...draft.measures].sort()]);
  const dirty = editing !== null && content(editing.draft) !== content(editing.saved);

  useEffect(() => {
    onDirtyChange?.(dirty);
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty, onDirtyChange]);
  useEffect(() => () => onDirtyChange?.(false), [onDirtyChange]);

  // En el móvil el formulario sale debajo de la lista: se lleva hasta él.
  const formKey = editing?.key;
  useEffect(() => {
    if (formKey === undefined) return;
    formRef.current?.focus({ preventScroll: true });
    formRef.current?.scrollIntoView?.({ block: 'nearest' });
  }, [formKey]);

  const show = (draft: Draft) => setEditing((current) => ({ key: (current?.key ?? 0) + 1, saved: draft, draft }));
  const open = (draft: Draft, opener: HTMLElement) => {
    openerRef.current = opener;
    if (dirty) leaving.show(draft);
    else show(draft);
  };
  const close = () => {
    setEditing(null);
    openerRef.current?.focus();
  };

  const fail = (error: unknown) => {
    const code = error instanceof ApiError ? error.message : '';
    toast.error(ERRORS.includes(code) ? t(`errors.${code}`) : t('errors.generic'));
    return code;
  };
  const drop = (id: string) => change((list) => list.filter((item) => item.id !== id));

  const save = async () => {
    if (!editing || busy) return;
    const { id, name, measures } = editing.draft;
    setBusy(true);
    try {
      const data = { name: name.trim(), measures };
      const saved = id ? await reportTemplatesApi.update(id, data) : await reportTemplatesApi.add(data);
      change((list) => (id ? list.map((item) => (item.id === id ? saved : item)) : [...list, saved]));
      toast.success(t('saved'));
      close();
    } catch (error) {
      // La ha borrado otra persona: lo escrito se queda, como una nueva.
      if (fail(error) === 'REPORT_NOT_FOUND' && id) {
        drop(id);
        setEditing((current) => current && { ...current, saved: BLANK, draft: { ...current.draft, id: null } });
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
    setEditing((current) => (current?.draft.id === template.id ? null : current));
  };

  const groupNames = (measures: readonly string[]) =>
    MEASURE_GROUPS.filter((group) => measures.some((m) => groupOf(m, custom) === group)).map((group) => tGroups(group)).join(', ');

  const canAdd = status === 'ready' && templates.length < MAX_TEMPLATES;
  return (
    <>
      <SettingsGrid>
        <SettingsColumn>
          <SettingsCard
            icon={<FileText size={18} />}
            title={t('title')}
            description={t('description')}
            action={canAdd && (
              <Button type="button" onClick={(e) => open(BLANK, e.currentTarget)}>
                <Plus size={16} /> {t('new')}
              </Button>
            )}
          >
            {templates.length > 0 && (
              <SettingsRows>
                {templates.map((template) => (
                  <div key={template.id} className="flex items-center gap-1 py-2 pl-4 pr-2">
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
        {editing && (
          <div ref={formRef} tabIndex={-1} className="min-w-0 scroll-mt-20 outline-none">
            <TemplateForm
              key={editing.key}
              draft={editing.draft}
              title={editing.draft.id ? t('editTitle', { name: editing.saved.name }) : t('new')}
              busy={busy}
              onChange={(draft) => setEditing((current) => current && { ...current, draft })}
              onSave={() => void save()}
              onCancel={close}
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
          if (leaving.target) show(leaving.target);
        }}
        onCancel={leaving.close}
      />
    </>
  );
}
