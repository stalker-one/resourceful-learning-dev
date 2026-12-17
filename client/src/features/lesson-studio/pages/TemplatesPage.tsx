import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  IoCheckmarkCircle,
  IoCloudDownloadOutline,
  IoCloudUploadOutline,
  IoCreateOutline,
  IoDocumentTextOutline,
  IoEaselOutline,
  IoEyeOutline,
  IoFileTrayFullOutline,
  IoLayersOutline,
  IoLibraryOutline,
  IoSchoolOutline,
  IoTrashOutline,
} from 'react-icons/io5';
import { cx } from '../../../ui/cx';
import {
  deleteSolTemplate,
  deleteTemplate,
  downloadSolTemplateFile,
  downloadTemplateFile,
  listSolTemplates,
  listTemplates,
  previewBuiltIn,
  previewSolTemplate,
  previewTemplate,
  setDefaultTemplate,
  uploadSolTemplate,
} from '../api';
import { SLIDES_ID } from '../components/DownloadDialog';
import { TemplatePreview } from '../components/TemplatePreview';
import { Button, Card, Dialog, Empty, LinkButton, Loading, Notice, PageHeader } from '../kit';
import { errorText } from '../lib';
import { SCHEME_LAYOUTS } from '../schemesLib';
import { studioPath } from '../shell/nav';
import s from '../styles/studio.module.css';
import { defaultFor, KIND_LABELS, SOL_FIELD_LABELS, solSummary } from '../templatesLib';
import type { BuiltInTemplate, SolTemplate, TemplateList, TemplateOutline, TemplateSummary } from '../types';
import t from './Templates.module.css';

const editPath = (id: string) => studioPath(`templates/${id}`);

/** How many section names a built-in card lists before "+ n more". */
const SHOWN_SECTIONS = 5;

type Previewing = { title: string; intro: string; load: () => Promise<TemplateOutline>; download?: () => Promise<void> };

/** What is being deleted: a lesson template or a SOL template. */
type Deleting = { kind: 'lesson'; template: TemplateSummary } | { kind: 'sol'; template: SolTemplate };

function DefaultChip({ label = 'Your default' }: { label?: string }) {
  return (
    <span className={cx(s.chip, s.chipReady)}>
      <IoCheckmarkCircle aria-hidden="true" />
      {label}
    </span>
  );
}

function BuiltInCard({
  template,
  list,
  onDefault,
  onPreview,
}: {
  template: BuiltInTemplate;
  list: TemplateList;
  onDefault: (id: string, scope: 'me' | 'school') => void;
  onPreview: (template: BuiltInTemplate) => void;
}) {
  const mine = list.defaultId === template.id;
  const school = list.schoolDefaultId === template.id;
  const more = template.sections.length - SHOWN_SECTIONS;
  return (
    <li className={cx(t.builtIn, mine && t.builtInChosen)}>
      <p className={t.sections} aria-label={`Sections in ${template.name}`}>
        {template.sections.slice(0, SHOWN_SECTIONS).map((section) => (
          <span key={section} className={t.section}>
            {section}
          </span>
        ))}
        {more > 0 ? <span className={t.sectionMore}>+ {more} more</span> : null}
      </p>
      <span className={t.category}>{template.category}</span>
      <strong className={t.name}>{template.name}</strong>
      <p className={t.description}>{template.description}</p>
      <div className={t.cardActions}>
        <Button small variant="ghost" onClick={() => onPreview(template)} icon={<IoEyeOutline />} aria-label={`Preview ${template.name}`}>
          Preview
        </Button>
        {mine ? (
          <DefaultChip label="Your Word default" />
        ) : (
          <Button small variant="outline" onClick={() => onDefault(template.id, 'me')} aria-label={`Use ${template.name} as my default`}>
            Use as my default
          </Button>
        )}
        {list.canManageSchool ? (
          school ? (
            <DefaultChip label="School default" />
          ) : (
            <Button small variant="ghost" onClick={() => onDefault(template.id, 'school')} aria-label={`Make ${template.name} the school default`}>
              Make school default
            </Button>
          )
        ) : null}
      </div>
    </li>
  );
}

function TemplateRow({
  template,
  list,
  onDefault,
  onDelete,
  onPreview,
}: {
  template: TemplateSummary;
  list: TemplateList;
  onDefault: (id: string, scope: 'me' | 'school') => void;
  onDelete: (template: TemplateSummary) => void;
  onPreview: (template: TemplateSummary) => void;
}) {
  const ready = template.status === 'ready';
  // Word and slides each have a default (#1319): a deck never replaces the Word choice.
  const slides = template.kind === 'pptx';
  const mineDefault = defaultFor(list, template.kind) === template.id;
  const schoolDefault = (slides ? list.schoolSlidesDefaultId : list.schoolDefaultId) === template.id;
  return (
    <li className={t.row}>
      <span className={t.kind} aria-hidden="true">
        {template.kind === 'pptx' ? <IoEaselOutline /> : <IoDocumentTextOutline />}
      </span>
      <span className={t.rowText}>
        <Link to={editPath(template.id)} className={t.rowName}>
          {template.name}
        </Link>
        <span className={t.rowMeta}>
          {KIND_LABELS[template.kind]}
          {template.slideCount ? ` · ${template.slideCount} slides` : ''} · {template.fieldCount} {template.fieldCount === 1 ? 'part' : 'parts'} to fill
          {template.scope === 'school' ? ' · Shared with your school' : ''}
          {template.hasExample ? ' · Example plan added' : ''}
        </span>
      </span>
      <span className={t.rowChips}>
        {ready ? (
          <span className={cx(s.chip, s.chipReady)}>Ready</span>
        ) : (
          <span className={cx(s.chip, s.chipDraft)}>{template.toCheck ? `${template.toCheck} to check` : 'Draft'}</span>
        )}
        {mineDefault ? <DefaultChip label={slides ? 'Your slides default' : 'Your Word default'} /> : null}
        {schoolDefault ? <DefaultChip label={slides ? 'School slides default' : 'School default'} /> : null}
      </span>
      <span className={t.rowActions}>
        <Button small variant="ghost" onClick={() => onPreview(template)} icon={<IoEyeOutline />} aria-label={`Preview ${template.name}`}>
          Preview
        </Button>
        {ready && !mineDefault ? (
          <Button small variant="outline" onClick={() => onDefault(template.id, 'me')} aria-label={`Use ${template.name} as my default`}>
            Use as default
          </Button>
        ) : null}
        {!ready && template.mine ? (
          // A draft is checked first; saving the check makes it the default (it is ticked there).
          <LinkButton small variant="outline" to={editPath(template.id)} aria-label={`Check ${template.name} and use it as my default`}>
            Use as default
          </LinkButton>
        ) : null}
        {ready && list.canManageSchool && template.scope === 'school' && !schoolDefault ? (
          <Button small variant="ghost" onClick={() => onDefault(template.id, 'school')} aria-label={`Make ${template.name} the school default`}>
            School default
          </Button>
        ) : null}
        {template.mine ? (
          <>
            <LinkButton small variant="ghost" to={editPath(template.id)} icon={<IoCreateOutline />} aria-label={`${ready ? 'Edit' : 'Check'} ${template.name}`}>
              {ready ? 'Edit' : 'Check'}
            </LinkButton>
            <Button small variant="ghost" onClick={() => onDelete(template)} icon={<IoTrashOutline />} aria-label={`Delete ${template.name}`} />
          </>
        ) : (
          <LinkButton small variant="ghost" to={editPath(template.id)} aria-label={`Try ${template.name} with a lesson`}>
            Try it
          </LinkButton>
        )}
      </span>
    </li>
  );
}

function SolRow({ template, onPreview, onDelete }: { template: SolTemplate; onPreview: (template: SolTemplate) => void; onDelete: (template: SolTemplate) => void }) {
  return (
    <li className={t.row}>
      <span className={t.kind} aria-hidden="true">
        <IoDocumentTextOutline />
      </span>
      <span className={t.rowText}>
        <strong className={t.rowName}>{template.name}</strong>
        <span className={t.rowMeta}>Word · {solSummary(template)}</span>
        <span className={t.columns} aria-label={`Columns in ${template.name}`}>
          {template.columns.map((column) => (
            <span key={column.index} className={cx(t.column, !column.field && t.columnEmpty)}>
              {column.header || 'Untitled'}
              {column.field ? ` → ${SOL_FIELD_LABELS[column.field]}` : ' · stays empty'}
            </span>
          ))}
        </span>
      </span>
      <span className={t.rowChips} />
      <span className={t.rowActions}>
        <Button small variant="ghost" onClick={() => onPreview(template)} icon={<IoEyeOutline />} aria-label={`Preview ${template.name}`}>
          Preview
        </Button>
        <Button small variant="ghost" onClick={() => onDelete(template)} icon={<IoTrashOutline />} aria-label={`Delete ${template.name}`} />
      </span>
    </li>
  );
}

/**
 * Slide 33, in four sections (#1267): lesson plan templates (built in), my lesson templates
 * (uploads, and the school's), scheme of learning templates (built in) and my SOL templates.
 */
export function TemplatesPage() {
  const location = useLocation();
  const [list, setList] = useState<TemplateList | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState(((location.state ?? {}) as { message?: string }).message ?? '');
  const [deleting, setDeleting] = useState<Deleting | null>(null);
  const [sols, setSols] = useState<SolTemplate[] | null>(null);
  const [uploading, setUploading] = useState(false);
  const solInput = useRef<HTMLInputElement>(null);
  const [previewing, setPreviewing] = useState<Previewing | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [lessonTemplates, solTemplates] = await Promise.all([listTemplates(), listSolTemplates()]);
      setList(lessonTemplates);
      setSols(solTemplates);
    } catch (err) {
      setError(errorText(err, 'We could not load your templates.'));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const choose = async (id: string, scope: 'me' | 'school') => {
    setError('');
    setMessage('');
    try {
      const chosen = await setDefaultTemplate(id, scope);
      const slides = id === SLIDES_ID || list?.templates.find((item) => item.id === id)?.kind === 'pptx';
      setList((current) => (current ? { ...current, ...chosen } : current));
      if (scope === 'school') setMessage(slides ? 'Your school’s slides default is updated.' : 'Your school’s default template is updated.');
      else if (id === SLIDES_ID) setMessage('Your slides now download as LessonStudio slides.');
      else setMessage(slides ? 'Your slides now download in this template. Your Word default stays as it was.' : 'Your lessons now download in this template.');
    } catch (err) {
      setError(errorText(err, 'We could not change the default template.'));
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setBusy(true);
    try {
      if (deleting.kind === 'sol') await deleteSolTemplate(deleting.template.id);
      else await deleteTemplate(deleting.template.id);
      setMessage(`“${deleting.template.name}” is deleted.`);
      setDeleting(null);
      await load();
    } catch (err) {
      setError(errorText(err, 'We could not delete this template.'));
    } finally {
      setBusy(false);
    }
  };

  const previewLayout = (template: BuiltInTemplate) =>
    setPreviewing({
      title: template.name,
      intro: 'A sample lesson in this layout, so you can see each section and what it holds.',
      load: () => previewBuiltIn(template.layout),
    });

  const previewUpload = (template: TemplateSummary) =>
    setPreviewing({
      title: template.name,
      intro: `The text of your ${KIND_LABELS[template.kind]} file, in order. Its fonts, colours and pictures stay in the file: download it to see them.`,
      load: () => previewTemplate(template.id),
      download: () => downloadTemplateFile(template.id, template.filename || `${template.name}.${template.kind}`),
    });

  const previewSol = (template: SolTemplate) =>
    setPreviewing({
      title: template.name,
      intro: `Your Word file's text, in order. ${solSummary(template)} Each week of a scheme becomes one row of its table.`,
      load: () => previewSolTemplate(template.id),
      download: () => downloadSolTemplateFile(template.id, template.filename || `${template.name}.docx`),
    });

  const downloadOriginal = async (download: () => Promise<void>) => {
    setError('');
    try {
      await download();
    } catch (err) {
      setError(errorText(err, 'We could not download the template.'));
    }
  };

  const uploadSol = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setMessage('');
    if (!file.name.toLowerCase().endsWith('.docx')) {
      setError('A scheme of learning template must be a Word (.docx) file.');
      return;
    }
    setError('');
    setUploading(true);
    try {
      const made = await uploadSolTemplate(file);
      setSols((current) => [made, ...(current ?? [])]);
      setMessage(`“${made.name}” is ready. ${solSummary(made)}`);
    } catch (err) {
      setError(errorText(err, 'We could not read that file.'));
    } finally {
      setUploading(false);
    }
  };

  const own = list?.templates.filter((item) => item.mine) ?? [];
  const shared = list?.templates.filter((item) => !item.mine) ?? [];

  return (
    <>
      <PageHeader
        icon={<IoLayersOutline />}
        eyebrow="Resources"
        title="Templates"
        subtitle="Choose how your lessons and schemes of learning download: one of our layouts, or your school’s own file, filled in for you."
        actions={
          <LinkButton to={studioPath('templates/new')} icon={<IoCloudUploadOutline />}>
            Upload a lesson template
          </LinkButton>
        }
      />
      {error ? <Notice tone="error">{error}</Notice> : null}
      <p className={message ? t.message : s.srOnly} role="status">
        {message}
      </p>

      {!list && !error ? <Loading label="Loading templates" /> : null}

      {list ? (
        <>
          <Card title="Lesson plan templates" icon={<IoLayersOutline />}>
            <p className={t.cardHint}>How each lesson downloads. Choose one of our layouts as your default.</p>
            <ul className={t.builtIns} aria-label="Lesson plan templates">
              {list.builtIn.map((template) => (
                <BuiltInCard key={template.id} template={template} list={list} onDefault={choose} onPreview={previewLayout} />
              ))}
            </ul>
          </Card>

          <Card
            title="My lesson templates"
            icon={<IoCloudUploadOutline />}
            action={
              own.length ? (
                <LinkButton small variant="outline" to={studioPath('templates/new')} icon={<IoCloudUploadOutline />}>
                  Upload
                </LinkButton>
              ) : null
            }
          >
            {own.length ? (
              <p className={t.cardHint}>
                Word and PowerPoint each have a default: Word documents and PDFs download in your Word default, and slides in your PowerPoint one. A draft is checked once before it can be used.
                {list.slidesDefaultId ? (
                  <>
                    {' '}
                    <button type="button" className={t.inlineLink} onClick={() => choose(SLIDES_ID, 'me')}>
                      Use LessonStudio slides instead
                    </button>
                  </>
                ) : null}
              </p>
            ) : null}
            {own.length ? (
              <ul className={t.rows} aria-label="My lesson templates">
                {own.map((template) => (
                  <TemplateRow key={template.id} template={template} list={list} onDefault={choose} onDelete={(item) => setDeleting({ kind: 'lesson', template: item })} onPreview={previewUpload} />
                ))}
              </ul>
            ) : (
              <Empty
                icon={<IoCloudUploadOutline />}
                title="No lesson templates uploaded yet"
                action={
                  <LinkButton small variant="outline" to={studioPath('templates/new')}>
                    Upload a lesson template
                  </LinkButton>
                }
              >
                Upload the Word or PowerPoint file your school plans lessons in. LessonStudio finds the parts to fill and keeps everything else as it is. Add an example plan and the AI writes to the same standard.
              </Empty>
            )}
            {shared.length || list.canManageSchool ? (
              <div className={t.subGroup}>
                <h3 className={t.subTitle}>
                  <IoSchoolOutline aria-hidden="true" /> Shared by your school
                </h3>
                {shared.length ? (
                  <ul className={t.rows} aria-label="School templates">
                    {shared.map((template) => (
                      <TemplateRow key={template.id} template={template} list={list} onDefault={choose} onDelete={(item) => setDeleting({ kind: 'lesson', template: item })} onPreview={previewUpload} />
                    ))}
                  </ul>
                ) : (
                  <p className={t.hint}>Share one of your templates with your school when you save it, and your teachers can use it too.</p>
                )}
              </div>
            ) : null}
          </Card>

          <Card title="Scheme of learning templates" icon={<IoLibraryOutline />}>
            <p className={t.cardHint}>The layouts a Scheme of Learning starts from. The AI plans the term in the one you choose, and it downloads as a Word table, a row a week.</p>
            <ul className={t.builtIns} aria-label="Scheme of learning templates">
              {SCHEME_LAYOUTS.map((layout) => (
                <li key={layout.key} className={t.builtIn}>
                  <p className={t.sections} aria-label={`What ${layout.name} includes`}>
                    {layout.points.map((point) => (
                      <span key={point} className={t.section}>
                        {point}
                      </span>
                    ))}
                  </p>
                  <span className={t.category}>Scheme of Learning</span>
                  <strong className={t.name}>{layout.name}</strong>
                  <p className={t.description}>{layout.description}</p>
                  <div className={t.cardActions}>
                    <LinkButton small variant="outline" to={`${studioPath('schemes/new')}?layout=${layout.key}`} aria-label={`Plan a scheme with ${layout.name}`}>
                      Plan a scheme with this
                    </LinkButton>
                  </div>
                </li>
              ))}
            </ul>
          </Card>

          <Card
            title="My SOL templates"
            icon={<IoFileTrayFullOutline />}
            action={
              sols?.length ? (
                <Button small variant="outline" onClick={() => solInput.current?.click()} disabled={uploading} icon={<IoCloudUploadOutline />}>
                  {uploading ? 'Reading…' : 'Upload'}
                </Button>
              ) : null
            }
          >
            <input ref={solInput} className={s.srOnly} type="file" accept=".docx" onChange={uploadSol} disabled={uploading} aria-label="SOL template file" tabIndex={-1} />
            {sols?.length ? (
              <ul className={t.rows} aria-label="My SOL templates">
                {sols.map((template) => (
                  <SolRow key={template.id} template={template} onPreview={previewSol} onDelete={(item) => setDeleting({ kind: 'sol', template: item })} />
                ))}
              </ul>
            ) : (
              <Empty
                icon={<IoFileTrayFullOutline />}
                title="No SOL templates uploaded yet"
                action={
                  <Button small variant="outline" onClick={() => solInput.current?.click()} disabled={uploading} icon={<IoCloudUploadOutline />}>
                    {uploading ? 'Reading the file…' : 'Upload a SOL template'}
                  </Button>
                }
              >
                Upload the Word file your school writes schemes of learning in. LessonStudio finds its week-by-week table and matches each column by its heading: week, dates, unit, topic, objective, lessons, assessment, support and standards. Your schemes then download into it, a row a week.
              </Empty>
            )}
          </Card>
        </>
      ) : null}

      <TemplatePreview
        title={previewing ? `Preview: ${previewing.title}` : 'Preview'}
        open={Boolean(previewing)}
        onClose={() => setPreviewing(null)}
        load={previewing?.load ?? (() => Promise.resolve({ blocks: [], truncated: false }))}
        intro={previewing?.intro}
        footer={
          previewing?.download ? (
            <Button variant="outline" icon={<IoCloudDownloadOutline />} onClick={() => previewing.download && void downloadOriginal(previewing.download)}>
              Download the file
            </Button>
          ) : undefined
        }
      />

      <Dialog
        title="Delete this template?"
        open={Boolean(deleting)}
        onClose={() => (busy ? undefined : setDeleting(null))}
        icon={<IoTrashOutline aria-hidden="true" />}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleting(null)} disabled={busy}>
              Cancel
            </Button>
            <Button variant="danger" onClick={confirmDelete} disabled={busy}>
              {busy ? 'Deleting…' : 'Delete template'}
            </Button>
          </>
        }
      >
        <p className={t.hint}>
          <strong>{deleting?.template.name}</strong> is removed for you
          {deleting?.kind === 'lesson' && deleting.template.scope === 'school' ? ' and your school' : ''}.{' '}
          {deleting?.kind === 'sol' ? 'Schemes you downloaded with it are not affected.' : 'Lessons you downloaded with it are not affected.'}
        </p>
      </Dialog>
    </>
  );
}
