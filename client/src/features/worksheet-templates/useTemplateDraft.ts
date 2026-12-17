import { useCallback, useEffect, useMemo, useState } from 'react';
import { createFetchLoader, type CurriculumOption } from '../../core/curriculum';
import {
  createTemplate,
  emptyDraft,
  getTemplate,
  listBlocks,
  previewTemplate,
  saveTemplate,
  tidyOverrides,
  withBlockIds,
  type BlockSpec,
  type TemplateDraft,
  type TemplateOverrides,
} from './api';

/**
 * Everything the builder's five steps share (#241): the draft, the curriculum cascade that fills
 * the year and subject lists, the live preview, and saving.
 *
 * It lives beside the steps rather than inside one of them because the steps are views onto one
 * template — changing the key stage on step 1 has to move the preview on step 2 and the defaults
 * on step 4, and a draft that only existed inside the step you were looking at could not do that.
 */

export type Status = { tone: 'ok' | 'error'; message: string } | null;

export type TemplateDraftState = {
  draft: TemplateDraft;
  setDraft: React.Dispatch<React.SetStateAction<TemplateDraft>>;
  /** Merge into the top level of `overrides`. */
  patch: (part: Partial<TemplateOverrides>) => void;
  /** Merge into one group inside `overrides`, e.g. `brand` or `type`. */
  patchGroup: <K extends keyof TemplateOverrides>(
    group: K,
    part: Partial<NonNullable<TemplateOverrides[K]>>,
  ) => void;
  years: CurriculumOption<string>[];
  subjects: CurriculumOption<number>[];
  catalogue: BlockSpec[];
  previewHtml: string;
  /** How many pages the sample prints as, from the renderer — `null` until it has said. */
  previewPages: number | null;
  /** The saved id, or null while the template is still new. */
  id: string | null;
  loading: boolean;
  busy: boolean;
  status: Status;
  setStatus: (status: Status) => void;
  /** True when the draft differs from what was last saved. */
  dirty: boolean;
  save: () => Promise<string | null>;
  run: (what: string, action: () => Promise<unknown>) => Promise<void>;
};

export function useTemplateDraft(templateId: string | null): TemplateDraftState {
  const [draft, setDraft] = useState<TemplateDraft>(emptyDraft());
  const [saved, setSaved] = useState<string>(() => JSON.stringify(emptyDraft()));
  const [id, setId] = useState<string | null>(templateId);
  const [years, setYears] = useState<CurriculumOption<string>[]>([]);
  const [subjects, setSubjects] = useState<CurriculumOption<number>[]>([]);
  const [catalogue, setCatalogue] = useState<BlockSpec[]>([]);
  const [previewHtml, setPreviewHtml] = useState('');
  const [previewPages, setPreviewPages] = useState<number | null>(null);
  const [loading, setLoading] = useState(Boolean(templateId));
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<Status>(null);

  const curriculum = useMemo(() => createFetchLoader(), []);

  // The palette comes from the engine, so a block it can draw is a block a school can place.
  useEffect(() => {
    let cancelled = false;
    listBlocks()
      .then((result) => { if (!cancelled) setCatalogue(result?.blocks ?? []); })
      .catch(() => { /* the palette stays empty; the rest of the builder still works */ });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!templateId) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    getTemplate(templateId)
      .then((template) => {
        if (cancelled) return;
        const next: TemplateDraft = {
          name: template.name,
          keyStage: template.keyStage,
          yearGroup: template.yearGroup,
          subjectId: template.subjectId,
          isDefault: template.isDefault,
          // What was saved, not the starting four: opening a template must show the template.
          // Blocks saved before they could repeat have no ids, so they are given theirs (#264).
          overrides: {
            ...(template.overrides ?? {}),
            ...(template.overrides?.blocks
              ? { blocks: withBlockIds(template.overrides.blocks) }
              : {}),
          },
        };
        setDraft(next);
        setSaved(JSON.stringify(next));
        setId(template.id);
      })
      .catch((err: unknown) =>
        setStatus({
          tone: 'error',
          message: err instanceof Error ? err.message : 'Could not open that template',
        }),
      )
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [templateId]);

  // Key stage decides the years; key stage and year together decide the subjects. A choice the
  // new list cannot honour is cleared rather than left behind pointing at nothing.
  useEffect(() => {
    const control = new AbortController();
    curriculum
      .listYears(draft.keyStage, control.signal)
      .then((options) => {
        setYears(options);
        setDraft((current) =>
          current.yearGroup && !options.some((option) => option.name === current.yearGroup)
            ? { ...current, yearGroup: '', subjectId: null }
            : current,
        );
      })
      .catch(() => setYears([]));
    return () => control.abort();
  }, [curriculum, draft.keyStage]);

  useEffect(() => {
    const control = new AbortController();
    curriculum
      .listSubjects(
        { keyStage: draft.keyStage, yearGroup: draft.yearGroup || undefined },
        control.signal,
      )
      .then((options) => {
        setSubjects(options);
        setDraft((current) =>
          current.subjectId != null && !options.some((option) => option.id === current.subjectId)
            ? { ...current, subjectId: null }
            : current,
        );
      })
      .catch(() => setSubjects([]));
    return () => control.abort();
  }, [curriculum, draft.keyStage, draft.yearGroup]);

  // The preview is the real renderer against a sample sheet, so what is shown is what prints.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      previewTemplate({
        keyStage: draft.keyStage,
        overrides: tidyOverrides(draft.overrides),
        name: draft.name || 'Preview',
      })
        .then((result) => {
          setPreviewHtml(result.html);
          setPreviewPages(result.pages ?? null);
        })
        .catch(() => {
          setPreviewHtml('');
          setPreviewPages(null);
        });
    }, 400);
    return () => window.clearTimeout(timer);
  }, [draft.keyStage, draft.overrides, draft.name]);

  const patch = useCallback(
    (part: Partial<TemplateOverrides>) =>
      setDraft((current) => ({ ...current, overrides: { ...current.overrides, ...part } })),
    [],
  );

  const patchGroup = useCallback(
    <K extends keyof TemplateOverrides>(
      group: K,
      part: Partial<NonNullable<TemplateOverrides[K]>>,
    ) =>
      setDraft((current) => ({
        ...current,
        overrides: {
          ...current.overrides,
          [group]: { ...((current.overrides[group] ?? {}) as object), ...part },
        },
      })),
    [],
  );

  const run = useCallback(async (what: string, action: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await action();
      setStatus({ tone: 'ok', message: what });
    } catch (err) {
      setStatus({
        tone: 'error',
        message: err instanceof Error ? err.message : 'That did not work',
      });
    } finally {
      setBusy(false);
    }
  }, []);

  const save = useCallback(async () => {
    setBusy(true);
    try {
      const body = { ...draft, overrides: tidyOverrides(draft.overrides) };
      const result = id ? await saveTemplate(id, body) : await createTemplate(body);
      const next: TemplateDraft = {
        name: result.name,
        keyStage: result.keyStage,
        yearGroup: result.yearGroup,
        subjectId: result.subjectId,
        isDefault: result.isDefault,
        overrides: result.overrides ?? {},
      };
      setDraft(next);
      setSaved(JSON.stringify(next));
      setId(result.id);
      setStatus({
        tone: 'ok',
        message: id ? 'Saved. New worksheets for this key stage use it.' : 'Template created.',
      });
      return result.id;
    } catch (err) {
      setStatus({
        tone: 'error',
        message: err instanceof Error ? err.message : 'That did not save',
      });
      return null;
    } finally {
      setBusy(false);
    }
  }, [draft, id]);

  return {
    draft,
    setDraft,
    patch,
    patchGroup,
    years,
    subjects,
    catalogue,
    previewHtml,
    previewPages,
    id,
    loading,
    busy,
    status,
    setStatus,
    dirty: JSON.stringify(draft) !== saved,
    save,
    run,
  };
}
