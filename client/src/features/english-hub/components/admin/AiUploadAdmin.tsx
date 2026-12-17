import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  IoAlertCircleOutline,
  IoArrowForward,
  IoCheckmarkCircle,
  IoCloudUploadOutline,
  IoDownloadOutline,
  IoRefresh,
  IoSparklesOutline,
} from 'react-icons/io5';
import {
  detectSection,
  getSectionContent,
  importSectionContent,
  pollFullTextImport,
  saveSectionData,
  setSectionPublished,
  startFullTextImport,
  type SectionContentState,
  type SectionDetection,
} from '../../api';
import { downloadTemplate } from '../../content/docTemplate';
import { targetLabel, UPLOAD_TARGETS, type ContentKey, type UploadTarget } from '../../content/templates';
import type { EnglishHubArticle } from '../../types';
import { ContentEditor } from './ContentEditor';
import styles from './FullTextAdmin.module.css';
import { POLL_MS } from './poll';
import { summary } from './sectionInfo';

type Choice = UploadTarget | 'auto';

type Phase =
  | { name: 'pick' }
  | { name: 'detecting' }
  | { name: 'confirm'; detection: SectionDetection }
  | { name: 'uploading'; target: UploadTarget; percent: number; stage: string }
  | { name: 'done'; target: UploadTarget; summary: string; warnings: string[]; content?: SectionContentState }
  | { name: 'failed'; target: UploadTarget | null; message: string };

type Props = {
  article: Pick<EnglishHubArticle, 'id' | 'title' | 'slug' | 'kind'>;
  /** Open a section's own editor: the study page, the full text, or the Overview's first part. */
  onOpen: (target: UploadTarget) => void;
  /** Preselect a section, e.g. from a study page's "Upload Content with AI" button. */
  initialChoice?: Choice;
  pollMs?: number;
};

const message = (err: unknown) => (err instanceof Error ? err.message : 'Something went wrong');

/**
 * "Upload Content with AI" (#989): the one place a content document is uploaded. The AI suggests
 * which section the document is for (or the admin picks it), reads it part by part into that
 * section's content as a draft, and the admin then checks, edits and publishes it from that
 * section's own link. The Overview's draft is checked here and published into the Overview's parts.
 */
export function AiUploadAdmin({ article, onOpen, initialChoice = 'auto', pollMs = POLL_MS }: Props) {
  const [file, setFile] = useState<File | null>(null);
  const [pasted, setPasted] = useState('');
  const [choice, setChoice] = useState<Choice>(initialChoice);
  const [phase, setPhase] = useState<Phase>({ name: 'pick' });
  const [error, setError] = useState<string | null>(null);
  const [overviewDraft, setOverviewDraft] = useState<Record<string, unknown> | null>(null);
  const [applied, setApplied] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  function source(): FormData | null {
    const form = new FormData();
    if (file) form.set('file', file);
    else if (pasted.trim()) form.set('text', pasted);
    else return null;
    return form;
  }

  const wait = () => new Promise((resolve) => window.setTimeout(resolve, pollMs));

  async function upload(target: UploadTarget) {
    const form = source();
    if (!form) return;
    setError(null);
    setApplied(null);
    setPhase({ name: 'uploading', target, percent: 0, stage: 'Starting' });
    try {
      if (target === 'full-text') {
        form.set('kind', article.kind === 'novel' ? 'novel' : 'play');
        form.set('withNotes', 'true');
        await startFullTextImport(article.id, form);
        for (;;) {
          await wait();
          if (!alive.current) return;
          const text = await pollFullTextImport(article.id);
          if (text.import.status === 'running') {
            setPhase({ name: 'uploading', target, percent: text.import.percent, stage: text.import.stage });
            continue;
          }
          if (text.import.status === 'failed') throw new Error(text.import.error || 'The upload failed');
          const s = text.stats;
          setPhase({
            name: 'done',
            target,
            summary: `${s.scenes} scenes · ${s.lines} lines · ${s.notes} notes`,
            warnings: text.warnings,
          });
          return;
        }
      }
      const key = target as ContentKey;
      await importSectionContent(article.id, key, form);
      for (;;) {
        await wait();
        if (!alive.current) return;
        const state = await getSectionContent(article.id, key);
        if (state.import.status === 'running') {
          setPhase({ name: 'uploading', target, percent: state.import.percent, stage: state.import.stage });
          continue;
        }
        if (state.import.status === 'failed') throw new Error(state.import.error || 'The upload failed');
        if (key === 'overview') setOverviewDraft(state.data);
        setPhase({ name: 'done', target, summary: summary(state.data), warnings: state.warnings, content: state });
        return;
      }
    } catch (err) {
      if (alive.current) setPhase({ name: 'failed', target, message: message(err) });
    }
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const form = source();
    if (!form) {
      setError('Choose the document or paste its text first.');
      return;
    }
    if (choice !== 'auto') {
      await upload(choice);
      return;
    }
    setError(null);
    setPhase({ name: 'detecting' });
    try {
      const detection = await detectSection(article.id, form);
      setChoice(detection.sectionKey);
      setPhase({ name: 'confirm', detection });
    } catch (err) {
      setPhase({ name: 'failed', target: null, message: message(err) });
    }
  }

  async function publishOverview() {
    if (!overviewDraft) return;
    setBusy(true);
    setError(null);
    try {
      await saveSectionData(article.id, 'overview', overviewDraft);
      const published = await setSectionPublished(article.id, 'overview', true);
      setApplied(published.applied ?? []);
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }

  const working = phase.name === 'detecting' || phase.name === 'uploading';
  const hasSource = Boolean(file || pasted.trim());

  return (
    <div className={styles.root}>
      <header className={styles.head}>
        <div>
          <h2 className={styles.title}>Upload Content with AI</h2>
          <p className={styles.lead}>
            Upload a content document for {article.title}. The AI works out which section it is for (or choose it
            yourself), fills that section as a draft, and you check, edit, add pictures and publish it from the
            section&apos;s own link.
          </p>
        </div>
      </header>

      {error ? (
        <p className={styles.error} role="alert">
          <IoAlertCircleOutline aria-hidden />
          {error}
        </p>
      ) : null}

      <form className={styles.card} onSubmit={(e) => void onSubmit(e)} aria-labelledby="ai-upload">
        <h3 id="ai-upload" className={styles.cardTitle}>
          <IoCloudUploadOutline aria-hidden />
          Document
        </h3>
        <div className={styles.row}>
          <label className={styles.field}>
            <span>Document</span>
            <input
              ref={fileInput}
              type="file"
              accept=".docx,.pdf,.txt,.pptx"
              disabled={working}
              onChange={(e) => {
                setFile(e.target.files?.[0] ?? null);
                setPhase({ name: 'pick' });
              }}
            />
          </label>
          <label className={styles.field}>
            <span>Section</span>
            <select value={choice} disabled={working} onChange={(e) => setChoice(e.target.value as Choice)}>
              <option value="auto">Let AI decide</option>
              {UPLOAD_TARGETS.map((t) => (
                <option key={t.key} value={t.key}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        {/* A Word template asking for exactly what the chosen page needs (#1194). */}
        <p className={styles.muted}>
          {choice === 'auto'
            ? 'Choose a section to download its Word template: one heading for every part the page shows.'
            : `Writing new content? Start from the ${targetLabel(choice)} template, so the upload finds every part.`}{' '}
          {choice !== 'auto' ? (
            <button type="button" className={styles.secondary} onClick={() => downloadTemplate(choice, article.title)}>
              <IoDownloadOutline aria-hidden /> Download {targetLabel(choice)} template
            </button>
          ) : null}
        </p>
        <label className={styles.field}>
          <span>…or paste the text</span>
          <textarea rows={4} value={pasted} disabled={Boolean(file) || working} onChange={(e) => setPasted(e.target.value)} />
        </label>
        <div className={styles.actions}>
          {phase.name !== 'confirm' ? (
            <button type="submit" className={styles.primary} disabled={working || !hasSource}>
              <IoSparklesOutline aria-hidden />
              {choice === 'auto' ? 'Upload' : `Upload to ${targetLabel(choice)}`}
            </button>
          ) : null}
        </div>

        {phase.name === 'detecting' ? (
          <p className={styles.muted} role="status">
            <IoRefresh aria-hidden /> Working out which section this is…
          </p>
        ) : null}

        {phase.name === 'confirm' ? (
          <div className={styles.confirm} role="status">
            <p>
              This looks like <strong>{targetLabel(phase.detection.sectionKey)}</strong>
              {phase.detection.confidence < 0.6 ? ' (not sure — please check)' : ''}. {phase.detection.reason}
            </p>
            <p className={styles.muted}>Change the Section above if that is wrong.</p>
            <div className={styles.actions}>
              <button type="button" className={styles.primary} onClick={() => void upload(choice === 'auto' ? phase.detection.sectionKey : choice)}>
                <IoSparklesOutline aria-hidden />
                Fill {targetLabel(choice === 'auto' ? phase.detection.sectionKey : choice)}
              </button>
              <button type="button" className={styles.secondary} onClick={() => setPhase({ name: 'pick' })}>
                Cancel
              </button>
            </div>
          </div>
        ) : null}

        {phase.name === 'uploading' ? (
          <>
            <progress className={styles.bar} max={100} value={phase.percent} aria-label="Upload progress" />
            <p className={styles.muted} role="status">
              Filling {targetLabel(phase.target)}: {phase.percent}% {phase.stage ? `— ${phase.stage}` : ''}. Long
              documents take a few minutes; you can leave this page and the section will show its progress.
            </p>
          </>
        ) : null}

        {phase.name === 'failed' ? (
          <div className={styles.error} role="alert">
            <IoAlertCircleOutline aria-hidden />
            <span>The upload failed: {phase.message}</span>
          </div>
        ) : null}
      </form>

      {phase.name === 'done' && phase.target !== 'overview' ? (
        <section className={styles.card} aria-labelledby="ai-done">
          <h3 id="ai-done" className={styles.cardTitle}>
            <IoCheckmarkCircle aria-hidden />
            {targetLabel(phase.target)} is filled — as a draft
          </h3>
          <p className={styles.muted}>Found: {phase.summary || 'content'}</p>
          {phase.warnings.length > 0 ? (
            <ul className={styles.warnings} aria-label="Upload warnings">
              {phase.warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          ) : null}
          <div className={styles.actions}>
            <button type="button" className={styles.primary} onClick={() => onOpen(phase.target)}>
              Review and publish {targetLabel(phase.target)} <IoArrowForward aria-hidden />
            </button>
          </div>
        </section>
      ) : null}

      {phase.name === 'done' && phase.target === 'overview' && overviewDraft ? (
        <section className={styles.card} aria-labelledby="ai-overview">
          <div className={styles.cardHead}>
            <h3 id="ai-overview" className={styles.cardTitle}>
              <IoCheckmarkCircle aria-hidden />
              Overview draft
            </h3>
            <div className={styles.actions}>
              <button type="button" className={styles.primary} disabled={busy} onClick={() => void publishOverview()}>
                <IoCheckmarkCircle aria-hidden />
                Publish to overview
              </button>
            </div>
          </div>
          {applied ? (
            <div className={styles.confirm} role="status">
              <p>
                Published. Filled: <strong>{applied.length ? applied.join(', ') : 'nothing new'}</strong>. Each part can now be
                edited from its own link in the sidebar.
              </p>
              <div className={styles.actions}>
                <button type="button" className={styles.secondary} onClick={() => onOpen('overview')}>
                  Open Hero banner <IoArrowForward aria-hidden />
                </button>
              </div>
            </div>
          ) : (
            <p className={styles.muted}>
              Check the parts below and change anything first. Publishing writes them into the Overview; parts the document
              does not cover are left as they are.
            </p>
          )}
          {phase.warnings.length > 0 ? (
            <ul className={styles.warnings} aria-label="Upload warnings">
              {phase.warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          ) : null}
          <ContentEditor value={overviewDraft} onChange={setOverviewDraft} />
        </section>
      ) : null}
    </div>
  );
}
