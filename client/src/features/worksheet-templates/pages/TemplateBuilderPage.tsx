import { useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  IoArrowBackOutline,
  IoArrowForwardOutline,
  IoCloudUploadOutline,
  IoCopyOutline,
  IoDownloadOutline,
  IoRefreshOutline,
  IoSaveOutline,
} from 'react-icons/io5';
import { AdminPage } from '../../../ui/layout/AdminPage';
import { Badge, Button, Card, Input, Select, Stepper, Toggle, cx } from '../../../ui';
import { PagePreview } from '../../../ui/PagePreview/PagePreview';
import {
  duplicateTemplate,
  emptyDraft,
  KEY_STAGE_LABELS,
  KEY_STAGES,
  resetTemplate,
  tidyOverrides,
  withBlockIds,
  type BlockChoice,
  type TemplateDraft,
  type TemplateImage,
  type TemplateOverrides,
} from '../api';
import { useTemplateDraft } from '../useTemplateDraft';
import { BlockEditor } from '../components/BlockEditor';
import { BlockSettings } from '../components/BlockSettings';
import { PictureLibrary } from '../components/PictureLibrary';
import { ColourField, NumberField } from '../components/fields';
import styles from './TemplateBuilder.module.css';

/**
 * Edit one worksheet template, on a page of its own, in five steps (#241).
 *
 * The steps are places to find a setting, not gates: a template you are editing is already valid,
 * and you may have opened it to change one colour. So every step is reachable from the rail at any
 * time and Save is in the header throughout.
 *
 * The page is exactly as tall as the window and never scrolls itself — each pane scrolls instead.
 * A live preview stays beside the settings the whole way, because the only real question while
 * editing a template is "what does that do to the sheet?".
 */

const STEPS = [
  { key: 'basics', label: 'Basic details' },
  { key: 'layout', label: 'Layout & sections' },
  { key: 'style', label: 'Style & branding' },
  { key: 'rules', label: 'Rules & behaviour' },
  { key: 'review', label: 'Review & publish' },
];

/** What this template changes, in words, for the review step. */
function changeList(overrides: TemplateOverrides): { name: string; value: string }[] {
  const tidy = tidyOverrides(overrides);
  const out: { name: string; value: string }[] = [];
  const names: Record<string, string> = {
    blocks: 'Layout & sections',
    brand: 'Brand',
    type: 'Type',
    spacing: 'Spacing',
    sections: 'Sections',
    answers: 'Answers',
    show: 'What appears',
    challengeLabel: 'Challenge heading',
  };
  for (const [key, value] of Object.entries(tidy)) {
    if (key === 'blocks' && Array.isArray(value)) {
      out.push({ name: names.blocks, value: `${value.length} block${value.length === 1 ? '' : 's'} arranged` });
      continue;
    }
    if (value && typeof value === 'object') {
      const fields = Object.keys(value as object);
      out.push({ name: names[key] ?? key, value: fields.join(', ') });
      continue;
    }
    out.push({ name: names[key] ?? key, value: String(value) });
  }
  return out;
}

export default function TemplateBuilderPage() {
  const { id: routeId } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const state = useTemplateDraft(routeId ?? null);
  const {
    draft, setDraft, patch, patchGroup, years, subjects, catalogue,
    previewHtml, previewPages, id, loading, busy, status, setStatus, dirty, save, run,
  } = state;

  const [step, setStep] = useState(0);
  const [openBlock, setOpenBlock] = useState<string | null>(null);
  const importRef = useRef<HTMLInputElement>(null);

  const blocks = useMemo(() => draft.overrides.blocks ?? [], [draft.overrides.blocks]);
  const selectedBlock = useMemo(
    () => blocks.find((block) => block.id === openBlock) ?? null,
    [blocks, openBlock],
  );
  const show = draft.overrides.show ?? {};
  const stageName = KEY_STAGE_LABELS[draft.keyStage] ?? draft.keyStage;

  const setBlocks = (next: BlockChoice[]) => patch({ blocks: next });

  const patchBlock = (id: string, part: Partial<BlockChoice>) =>
    setBlocks(blocks.map((block) => (block.id === id ? { ...block, ...part } : block)));

  const exportJson = () => {
    const body = JSON.stringify({ ...draft, overrides: tidyOverrides(draft.overrides) }, null, 2);
    const url = URL.createObjectURL(new Blob([body], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `${(draft.name || 'worksheet-template').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const importJson = async (file: File) => {
    try {
      const parsed = JSON.parse(await file.text()) as Partial<TemplateDraft>;
      const overrides = (parsed.overrides ?? {}) as TemplateOverrides;
      setDraft({
        ...emptyDraft(parsed.keyStage ?? 'KS3'),
        ...parsed,
        name: parsed.name ?? 'Imported template',
        // A file exported before blocks could repeat has none of their ids (#263), and the editor
        // addresses every row by id — without this the arrangement opens unusable.
        overrides: overrides.blocks
          ? { ...overrides, blocks: withBlockIds(overrides.blocks) }
          : overrides,
      });
      setStatus({ tone: 'ok', message: 'Imported. Check it over, then save.' });
    } catch {
      setStatus({ tone: 'error', message: 'That file is not a template.' });
    }
  };

  const onSave = async () => {
    const savedId = await save();
    if (savedId && !routeId) navigate(`/admin/worksheet-templates/${savedId}`, { replace: true });
  };

  /**
   * Back and Next at the foot of every step (#245). The rail alone was not enough: it is at the
   * top of a pane you have scrolled away from, and someone filling a template in for the first
   * time expects to be led through it rather than to go hunting.
   */
  const steps = (
    <div className={styles.steps}>
      <Button
        variant="ghost"
        leadingIcon={<IoArrowBackOutline />}
        disabled={step === 0}
        onClick={() => setStep((current) => Math.max(0, current - 1))}
      >
        Back
      </Button>
      <span className={styles.stepsWhere}>
        {`Step ${step + 1} of ${STEPS.length} · ${STEPS[step].label}`}
      </span>
      {step === STEPS.length - 1 ? (
        // The last step has nowhere to go next, and a permanently greyed-out button is a control
        // that exists only to be unusable. The template's own actions take the place (#271).
        <div className={styles.stepsEnd}>
          {id && (
            <Button
              variant="secondary"
              leadingIcon={<IoRefreshOutline />}
              onClick={() =>
                void run('Back to the key stage defaults.', async () => {
                  const reset = await resetTemplate(id);
                  setDraft((c) => ({ ...c, overrides: reset.overrides ?? {} }));
                })
              }
            >
              Reset to defaults
            </Button>
          )}
          <Button leadingIcon={<IoSaveOutline />} loading={busy} onClick={() => void onSave()}>
            {id ? 'Save template' : 'Create template'}
          </Button>
        </div>
      ) : (
        <Button
          variant="secondary"
          trailingIcon={<IoArrowForwardOutline />}
          onClick={() => setStep((current) => Math.min(STEPS.length - 1, current + 1))}
        >
          Next
        </Button>
      )}
    </div>
  );

  const preview = (
    <Card padding="none" className={styles.pane} as="section" aria-label="Live preview">
      <div className={styles.previewHead}>
        <h2 className={styles.paneTitle}>Live preview</h2>
        <Badge tone="neutral" outline>{stageName}</Badge>
      </div>
      <p className={styles.paneHint}>The sample sheet, rendered with this template.</p>
      <div className={styles.previewBody}>
        <PagePreview
          html={previewHtml}
          pages={previewPages}
          title="Worksheet preview"
          loading={!previewHtml}
        />
      </div>
    </Card>
  );

  const body = () => {
    if (step === 1) {
      return (
        <Card padding="none" className={styles.paneFlush} as="section" aria-label="Layout and sections">
          <BlockEditor
            catalogue={catalogue}
            blocks={blocks}
            onChange={setBlocks}
            selected={openBlock}
            onSelect={setOpenBlock}
            settings={
              selectedBlock ? (
                <BlockSettings
                  block={selectedBlock}
                  spec={catalogue.find((spec) => spec.kind === selectedBlock.kind)}
                  subjects={subjects}
                  onChange={(part) => patchBlock(selectedBlock.id, part)}
                  onClose={() => setOpenBlock(null)}
                />
              ) : null
            }
            extra={
              <PictureLibrary
                images={draft.overrides.images ?? []}
                catalogue={catalogue}
                blocks={blocks}
                onChange={(images: TemplateImage[]) => patch({ images })}
              />
            }
          />
          {steps}
        </Card>
      );
    }

    if (step === 0) {
      return (
        <Card padding="none" className={styles.pane} as="section" aria-label="Basic details">
          <h2 className={styles.paneTitle}>Basic details</h2>
          <p className={styles.paneHint}>
            What this template is called, and which worksheets it applies to.
          </p>
          <div className={styles.fields}>
            <Input
              label="Template name"
              value={draft.name}
              placeholder="Oakwood house style"
              onChange={(event) => setDraft((c) => ({ ...c, name: event.target.value }))}
            />
            <Select
              label="Key stage"
              value={draft.keyStage}
              options={KEY_STAGES.map((code) => ({ value: code, label: KEY_STAGE_LABELS[code] ?? code }))}
              onChange={(event) => setDraft((c) => ({ ...c, keyStage: event.target.value }))}
            />
            <Select
              label="Year group"
              hint="Leave on every year to cover the whole key stage"
              value={draft.yearGroup}
              options={[
                { value: '', label: 'Every year' },
                ...years.map((year) => ({ value: year.name, label: year.name })),
              ]}
              onChange={(event) =>
                setDraft((c) => ({ ...c, yearGroup: event.target.value, subjectId: null }))
              }
            />
            <Select
              label="Subject"
              hint="Leave on every subject to cover them all"
              value={draft.subjectId == null ? '' : String(draft.subjectId)}
              options={[
                { value: '', label: 'Every subject' },
                ...subjects.map((subject) => ({ value: String(subject.id), label: subject.name })),
              ]}
              onChange={(event) =>
                setDraft((c) => ({
                  ...c,
                  subjectId: event.target.value === '' ? null : Number(event.target.value),
                }))
              }
            />
          </div>
          {steps}
        </Card>
      );
    }

    if (step === 2) {
      return (
        <Card padding="none" className={styles.pane} as="section" aria-label="Style and branding">
          <h2 className={styles.paneTitle}>Style &amp; branding</h2>
          <p className={styles.paneHint}>Your school on the sheet, and how the type sits.</p>
          <div className={styles.fields}>
            <Input
              label="School name"
              value={draft.overrides.brand?.name ?? ''}
              placeholder="Resourceful Learning"
              onChange={(event) => patchGroup('brand', { name: event.target.value || undefined })}
            />
            <Input
              label="Header line"
              value={draft.overrides.brand?.tagline ?? ''}
              placeholder="Curriculum aligned · Automatically checked · Ready to print"
              onChange={(event) => patchGroup('brand', { tagline: event.target.value || undefined })}
            />
            <Input
              label="Logo URL"
              hint="Shown in the header of every sheet"
              value={draft.overrides.brand?.logoUrl ?? ''}
              placeholder="https://…/logo.svg"
              onChange={(event) => patchGroup('brand', { logoUrl: event.target.value || undefined })}
            />
            <ColourField
              label="Brand colour"
              value={draft.overrides.brand?.primary}
              onChange={(primary) => patchGroup('brand', { primary })}
            />
          </div>

          <div className={styles.section}>
            <h3 className={styles.sectionTitle}>Type and spacing</h3>
            <div className={styles.fields}>
              <NumberField
                label="Body size (pt)"
                placeholder="key stage default"
                value={draft.overrides.type?.bodyPt}
                onChange={(bodyPt) => patchGroup('type', { bodyPt })}
              />
              <NumberField
                label="Title size (pt)"
                placeholder="key stage default"
                value={draft.overrides.type?.headingPt}
                onChange={(headingPt) => patchGroup('type', { headingPt })}
              />
              <NumberField
                label="Line height"
                step={0.05}
                placeholder="key stage default"
                value={draft.overrides.type?.lineHeight}
                onChange={(lineHeight) => patchGroup('type', { lineHeight })}
              />
              <NumberField
                label="Gap between questions (mm)"
                placeholder="key stage default"
                value={draft.overrides.spacing?.questionGapMm}
                onChange={(questionGapMm) => patchGroup('spacing', { questionGapMm })}
              />
              <NumberField
                label="Gap between sections (mm)"
                placeholder="key stage default"
                value={draft.overrides.spacing?.sectionGapMm}
                onChange={(sectionGapMm) => patchGroup('spacing', { sectionGapMm })}
              />
              <NumberField
                label="Page margin (mm)"
                placeholder="14"
                value={draft.overrides.spacing?.pageMarginMm}
                onChange={(pageMarginMm) => patchGroup('spacing', { pageMarginMm })}
              />
            </div>
          </div>
          {steps}
        </Card>
      );
    }

    if (step === 3) {
      return (
        <Card padding="none" className={styles.pane} as="section" aria-label="Rules and behaviour">
          <h2 className={styles.paneTitle}>Rules &amp; behaviour</h2>
          <p className={styles.paneHint}>
            How questions are numbered, how much room an answer gets, what else prints.
          </p>
          <div className={styles.fields}>
            <Select
              label="Section badge"
              value={draft.overrides.sections?.style ?? ''}
              options={[
                { value: '', label: 'Key stage default' },
                { value: 'numbered-panels', label: 'Numbered panels' },
                { value: 'lettered', label: 'Lettered A–D' },
                { value: 'lettered-exam', label: 'Lettered, exam style' },
              ]}
              onChange={(event) =>
                patchGroup('sections', {
                  style: (event.target.value || undefined) as
                    | 'numbered-panels'
                    | 'lettered'
                    | 'lettered-exam'
                    | undefined,
                })
              }
            />
            <Select
              label="Question numbering"
              value={draft.overrides.sections?.numbering ?? ''}
              options={[
                { value: '', label: 'Key stage default' },
                { value: 'per-panel', label: 'a) b) c) in each panel' },
                { value: 'continuous', label: '1. 2. 3. across the sheet' },
              ]}
              onChange={(event) =>
                patchGroup('sections', {
                  numbering: (event.target.value || undefined) as 'per-panel' | 'continuous' | undefined,
                })
              }
            />
            <Select
              label="Columns"
              value={String(draft.overrides.sections?.columns ?? '')}
              options={[
                { value: '', label: 'Key stage default' },
                { value: '1', label: 'One column' },
                { value: '2', label: 'Two columns' },
              ]}
              onChange={(event) =>
                patchGroup('sections', {
                  columns: event.target.value === '' ? undefined : Number(event.target.value),
                })
              }
            />
            <Select
              label="Writing space"
              value={draft.overrides.answers?.space ?? ''}
              options={[
                { value: '', label: 'Key stage default' },
                { value: 'box-large', label: 'Large box' },
                { value: 'box-generous', label: 'Generous box' },
                { value: 'lines-medium', label: 'Ruled lines' },
                { value: 'by-marks', label: 'Sized by marks' },
              ]}
              onChange={(event) =>
                patchGroup('answers', {
                  space: (event.target.value || undefined) as
                    | 'box-large'
                    | 'box-generous'
                    | 'lines-medium'
                    | 'by-marks'
                    | undefined,
                })
              }
            />
            <NumberField
              label="Answer box height (mm)"
              placeholder="key stage default"
              value={draft.overrides.answers?.boxMm}
              onChange={(boxMm) => patchGroup('answers', { boxMm })}
            />
            <Input
              label="Challenge heading"
              value={draft.overrides.challengeLabel ?? ''}
              placeholder="Stretch"
              onChange={(event) => patch({ challengeLabel: event.target.value || undefined })}
            />
          </div>

          <div className={styles.section}>
            <h3 className={styles.sectionTitle}>What appears on the sheet</h3>
            <div className={styles.switches}>
              {(
                [
                  ['marks', 'Marks'],
                  ['objective', 'Learning objective'],
                  ['metaStrip', 'Time and marks strip'],
                  ['keySkills', 'Key skills checklist'],
                  ['selfCheck', 'Self check'],
                  ['nextSteps', 'Next steps'],
                  ['wellDone', 'Well done panel'],
                  ['mascot', 'Mascot'],
                ] as const
              ).map(([key, label]) => (
                <Toggle
                  key={key}
                  label={label}
                  hint={show[key] === undefined ? 'Key stage default' : undefined}
                  checked={Boolean(show[key])}
                  onChange={(next) => patchGroup('show', { [key]: next })}
                />
              ))}
            </div>
          </div>
          {steps}
        </Card>
      );
    }

    const changes = changeList(draft.overrides);
    return (
      <Card padding="none" className={styles.pane} as="section" aria-label="Review and publish">
        <h2 className={styles.paneTitle}>Review &amp; publish</h2>
        <p className={styles.paneHint}>
          {`Everything below is what this template changes. Anything not listed keeps the ${stageName} default.`}
        </p>
        {changes.length === 0 ? (
          <p className={styles.untouched}>
            Nothing changed yet — this template prints exactly like the {stageName} default.
          </p>
        ) : (
          <ul className={styles.changes}>
            {changes.map((change) => (
              <li key={change.name} className={styles.change}>
                <span className={styles.changeName}>{change.name}</span>
                <span className={styles.changeValue}>{change.value}</span>
              </li>
            ))}
          </ul>
        )}

        <div className={styles.section}>
          <Toggle
            label="Use this template by default for its key stage"
            checked={draft.isDefault}
            onChange={(isDefault) => setDraft((c) => ({ ...c, isDefault }))}
          />
        </div>

        {steps}
      </Card>
    );
  };

  return (
    <AdminPage
      width="fill"
      eyebrow={
        <Link to="/admin/worksheet-templates" className={styles.backLink}>
          <IoArrowBackOutline aria-hidden />
          Worksheet templates
        </Link>
      }
      title={id ? 'Edit worksheet template' : 'New worksheet template'}
      description={
        loading ? 'Opening…' : `${draft.name || 'Untitled template'} · ${stageName}`
      }
      actions={
        <>
          {dirty && <Badge tone="warn">Unsaved changes</Badge>}
          {/* Export and import act on the whole template, like Duplicate and Save beside them —
              they were under a *Files* heading inside step 1, which is about the name and the
              curriculum it covers and nothing else (#271). */}
          <Button variant="ghost" leadingIcon={<IoDownloadOutline />} onClick={exportJson}>
            Export JSON
          </Button>
          <Button
            variant="ghost"
            leadingIcon={<IoCloudUploadOutline />}
            onClick={() => importRef.current?.click()}
          >
            Import JSON
          </Button>
          <input
            ref={importRef}
            type="file"
            accept="application/json"
            className={styles.file}
            aria-label="Import a template as JSON"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void importJson(file);
              event.target.value = '';
            }}
          />
          {id && (
            <Button
              variant="secondary"
              leadingIcon={<IoCopyOutline />}
              disabled={busy}
              onClick={() => void run('Duplicated.', () => duplicateTemplate(id))}
            >
              Duplicate
            </Button>
          )}
          <Button leadingIcon={<IoSaveOutline />} loading={busy} onClick={() => void onSave()}>
            {id ? 'Save template' : 'Create template'}
          </Button>
        </>
      }
      rail={
        <Stepper
          steps={STEPS}
          current={step}
          reachable="all"
          onSelect={setStep}
          aria-label="Template steps"
        />
      }
    >
      <div className={cx(styles.workbench, step === 1 && styles.workbenchLayout)}>
        {body()}
        {preview}
      </div>
      {status && (
        <p
          className={cx(styles.status, status.tone === 'error' && styles.statusError)}
          role="status"
        >
          {status.message}
        </p>
      )}
    </AdminPage>
  );
}
