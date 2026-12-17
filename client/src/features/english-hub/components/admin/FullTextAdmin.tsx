import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  IoAlertCircleOutline,
  IoCheckmarkCircle,
  IoCloudUploadOutline,
  IoDocumentTextOutline,
  IoEyeOutline,
  IoOpenOutline,
  IoRefresh,
  IoSparklesOutline,
  IoTrashOutline,
} from 'react-icons/io5';
import {
  EnglishHubError,
  deleteFullText,
  getAdminFullText,
  getAdminFullTextScene,
  patchFullTextScene,
  pollFullTextImport,
  previewFullText,
  setFullTextPublished,
  startFullTextImport,
} from '../../api';
import type {
  EnglishHubArticle,
  FullTextAdminResponse,
  FullTextPreviewResponse,
  FullTextSceneResponse,
} from '../../types';
import { cx } from '../../../../ui/cx';
import styles from './FullTextAdmin.module.css';
import { POLL_MS } from './poll';
import { QuizzesAdmin } from './QuizzesAdmin';


type Props = {
  article: Pick<EnglishHubArticle, 'id' | 'title' | 'slug' | 'kind'>;
  /**
   * Set in the admin page (#989): documents are uploaded on "Upload Content with AI", so this
   * screen only reviews and publishes, with a button there instead of its own import form.
   */
  onUpload?: () => void;
  /** How often a running import is polled; tests shorten it. */
  pollMs?: number;
};

/**
 * Read the Full Text, for admins (#952): import a set text through the engine (#924), review the
 * draft the server stored (#925), and publish it. Learners see nothing until it is published, and
 * a new import takes a published text back to draft.
 */
export function FullTextAdmin({ article, onUpload, pollMs = POLL_MS }: Props) {
  const [text, setText] = useState<FullTextAdminResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [pasted, setPasted] = useState('');
  // The story's own type (#964); the admin can still change it for one import.
  const [kind, setKind] = useState<'play' | 'novel'>(article.kind === 'novel' ? 'novel' : 'play');
  const [withNotes, setWithNotes] = useState(true);
  const [preview, setPreview] = useState<FullTextPreviewResponse | null>(null);
  const [openScene, setOpenScene] = useState<FullTextSceneResponse | null>(null);
  const [titleDraft, setTitleDraft] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setText(await getAdminFullText(article.id));
    } catch (err) {
      if (err instanceof EnglishHubError && err.status === 404) setText(null);
      else setError(err instanceof Error ? err.message : 'Could not load the text');
    } finally {
      setLoading(false);
    }
  }, [article.id]);

  useEffect(() => {
    setLoading(true);
    setText(null);
    setPreview(null);
    setOpenScene(null);
    void load();
  }, [load]);

  const running = text?.import.status === 'running';
  useEffect(() => {
    if (!running) return undefined;
    const timer = window.setInterval(() => {
      pollFullTextImport(article.id)
        .then(setText)
        .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Could not check the import'));
    }, pollMs);
    return () => window.clearInterval(timer);
  }, [running, article.id, pollMs]);

  function source(): FormData | null {
    const form = new FormData();
    form.set('kind', kind);
    form.set('withNotes', String(withNotes));
    if (file) form.set('file', file);
    else if (pasted.trim()) form.set('text', pasted);
    else {
      setError('Choose a file or paste the text first.');
      return null;
    }
    return form;
  }

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setBusy(false);
    }
  }

  function onPreview() {
    const form = source();
    if (form) void run(async () => setPreview(await previewFullText(article.id, form)));
  }

  function onImport(event: FormEvent) {
    event.preventDefault();
    const form = source();
    if (!form) return;
    if (text?.status === 'published' && !window.confirm('Importing again takes the published text back to draft until you publish it again. Continue?')) {
      return;
    }
    void run(async () => {
      await startFullTextImport(article.id, form);
      setPreview(null);
      setOpenScene(null);
      setText(await pollFullTextImport(article.id));
    });
  }

  function onPublish(published: boolean) {
    void run(async () => setText(await setFullTextPublished(article.id, published)));
  }

  function onDelete() {
    if (!window.confirm(`Delete the full text of ${article.title}? Learners' reading progress goes with it.`)) return;
    void run(async () => {
      await deleteFullText(article.id);
      setText(null);
      setOpenScene(null);
    });
  }

  function onOpenScene(sceneKey: string) {
    void run(async () => {
      const scene = await getAdminFullTextScene(article.id, sceneKey);
      setOpenScene(scene);
      setTitleDraft(scene.scene.title);
    });
  }

  function onSaveTitle(event: FormEvent) {
    event.preventDefault();
    if (!openScene || !titleDraft.trim()) return;
    void run(async () => {
      const { scene } = await patchFullTextScene(article.id, openScene.scene.key, { title: titleDraft.trim() });
      setOpenScene({ ...openScene, scene });
      await load();
    });
  }

  if (loading) return <p className={styles.muted}>Loading the full text…</p>;

  const has = Boolean(text && text.parts.length > 0);

  return (
    <div className={styles.root}>
      <header className={styles.head}>
        <div>
          <h2 className={styles.title}>Read the Full Text</h2>
          <p className={styles.lead}>
            Check the text of {article.title} and what the AI drafted, then publish. Learners see nothing until it is
            published.
          </p>
        </div>
        {text ? (
          <span className={cx(styles.badge, text.status === 'published' ? styles.badgeLive : styles.badgeDraft)}>
            {text.status === 'published' ? 'Published' : 'Draft'}
          </span>
        ) : null}
      </header>

      {error ? (
        <p className={styles.error} role="alert">
          <IoAlertCircleOutline aria-hidden />
          {error}
        </p>
      ) : null}

      {text?.import.status === 'running' ? (
        <section className={styles.card} aria-labelledby="ft-progress">
          <h3 id="ft-progress" className={styles.cardTitle}>
            <IoSparklesOutline aria-hidden />
            Importing…
          </h3>
          <progress className={styles.bar} max={100} value={text.import.percent} aria-label="Import progress" />
          <p className={styles.muted}>
            {text.import.percent}% — {text.import.stage || 'queued'}. A whole play takes a few minutes; you can leave
            this page and come back.
          </p>
        </section>
      ) : null}

      {text?.import.status === 'failed' ? (
        <p className={styles.error} role="alert">
          <IoAlertCircleOutline aria-hidden />
          The last import failed: {text.import.error || 'unknown error'}
        </p>
      ) : null}

      {has && text ? (
        <section className={styles.card} aria-labelledby="ft-review">
          <div className={styles.cardHead}>
            <h3 id="ft-review" className={styles.cardTitle}>
              <IoDocumentTextOutline aria-hidden />
              {text.kind === 'novel' ? 'Chapters' : 'Acts and scenes'}
            </h3>
            <div className={styles.actions}>
              <a className={styles.secondary} href={`/english-hub/${article.slug}/full-text`} target="_blank" rel="noreferrer">
                <IoOpenOutline aria-hidden />
                Open learner page
              </a>
              {text.status === 'published' ? (
                <button type="button" className={styles.secondary} disabled={busy} onClick={() => onPublish(false)}>
                  Unpublish
                </button>
              ) : (
                <button type="button" className={styles.primary} disabled={busy || running} onClick={() => onPublish(true)}>
                  <IoCheckmarkCircle aria-hidden />
                  Publish
                </button>
              )}
              <button type="button" className={styles.danger} disabled={busy || running} onClick={onDelete}>
                <IoTrashOutline aria-hidden />
                Delete
              </button>
            </div>
          </div>
          <dl className={styles.stats}>
            {(['parts', 'scenes', 'lines', 'notes'] as const).map((k) => (
              <div key={k}>
                <dt>{k === 'parts' ? (text.kind === 'novel' ? 'Parts' : 'Acts') : k[0].toUpperCase() + k.slice(1)}</dt>
                <dd>{text.stats[k]}</dd>
              </div>
            ))}
          </dl>
          {text.warnings.length > 0 ? (
            <ul className={styles.warnings} aria-label="Import warnings">
              {text.warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          ) : null}
          <div className={styles.review}>
            <ol className={styles.contents} aria-label="Contents">
              {text.parts.map((part) => (
                <li key={part.key}>
                  <strong className={styles.partLabel}>{part.label}</strong>
                  <ul>
                    {part.scenes.map((scene) => (
                      <li key={scene.key}>
                        <button
                          type="button"
                          className={cx(styles.sceneBtn, openScene?.scene.key === scene.key && styles.sceneBtnOn)}
                          onClick={() => onOpenScene(scene.key)}
                        >
                          <span>{scene.label}</span> {scene.title}
                        </button>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ol>
            <div className={styles.scene}>
              {openScene ? (
                <>
                  <form className={styles.titleForm} onSubmit={onSaveTitle}>
                    <label className={styles.field}>
                      <span>Scene title</span>
                      <input value={titleDraft} onChange={(e) => setTitleDraft(e.target.value)} maxLength={120} />
                    </label>
                    <button type="submit" className={styles.secondary} disabled={busy || !titleDraft.trim()}>
                      Save title
                    </button>
                  </form>
                  <p className={styles.muted}>
                    {openScene.scene.label}
                    {openScene.scene.location ? ` · ${openScene.scene.location}` : ''} · {openScene.index} of{' '}
                    {openScene.total} · {openScene.scene.notes.length} notes
                  </p>
                  <div className={styles.lines}>
                    {openScene.scene.lines.map((line) => (
                      <p key={line.id} className={cx(styles.line, line.kind === 'direction' && styles.direction, line.noteId && styles.noted)}>
                        {line.speaker ? <strong>{line.speaker} </strong> : null}
                        {line.text}
                      </p>
                    ))}
                  </div>
                  {openScene.scene.notes.length > 0 ? (
                    <ul className={styles.notes} aria-label="Notes">
                      {openScene.scene.notes.map((note) => (
                        <li key={note.id}>
                          <strong>“{note.quote}”</strong> — {note.meaning}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  {openScene.scene.recap ? (
                    <p className={styles.recap}>
                      <strong>Recap:</strong> {openScene.scene.recap.whatHappened}
                    </p>
                  ) : null}
                </>
              ) : (
                <p className={styles.muted}>Open a scene to check its lines, notes and recap.</p>
              )}
            </div>
          </div>
        </section>
      ) : null}

      {has && !running ? <QuizzesAdmin articleId={article.id} articleSlug={article.slug} pollMs={pollMs} /> : null}

      {onUpload ? (
        <section className={styles.card} aria-labelledby="ft-upload">
          <h3 id="ft-upload" className={styles.cardTitle}>
            <IoCloudUploadOutline aria-hidden />
            {has ? 'Upload a new version' : 'Upload the text'}
          </h3>
          <p className={styles.muted}>
            Documents are uploaded on Upload Content with AI; the text then appears here to check and publish.
          </p>
          <div className={styles.actions}>
            <button type="button" className={styles.primary} onClick={onUpload}>
              <IoCloudUploadOutline aria-hidden /> Upload Content with AI
            </button>
          </div>
        </section>
      ) : (
      <form className={styles.card} onSubmit={onImport} aria-labelledby="ft-import">
        <h3 id="ft-import" className={styles.cardTitle}>
          <IoCloudUploadOutline aria-hidden />
          {has ? 'Import again' : 'Import the text'}
        </h3>
        <p className={styles.muted}>
          A PDF, Word or text file of the whole {kind}, or paste it below. Acts and scenes (or chapters) are found from
          the headings; the AI writes notes and a recap for each scene.
        </p>
        <div className={styles.row}>
          <label className={styles.field}>
            <span>File</span>
            <input
              ref={fileInput}
              type="file"
              accept=".pdf,.docx,.txt,.pptx"
              onChange={(e) => {
                setFile(e.target.files?.[0] ?? null);
                setPreview(null);
              }}
            />
          </label>
          <label className={styles.field}>
            <span>Type</span>
            <select value={kind} onChange={(e) => setKind(e.target.value as 'play' | 'novel')}>
              <option value="play">Play (acts and scenes)</option>
              <option value="novel">Novel (chapters)</option>
            </select>
          </label>
        </div>
        <label className={styles.field}>
          <span>…or paste the text</span>
          <textarea
            rows={6}
            value={pasted}
            disabled={Boolean(file)}
            placeholder={'ACT I\nSCENE I. An open place.\nFIRST WITCH.\nWhen shall we three meet again?'}
            onChange={(e) => {
              setPasted(e.target.value);
              setPreview(null);
            }}
          />
        </label>
        <label className={styles.check}>
          <input type="checkbox" checked={withNotes} onChange={(e) => setWithNotes(e.target.checked)} />
          Write notes and recaps with AI (turn off to import the text only)
        </label>
        <div className={styles.actions}>
          <button type="button" className={styles.secondary} disabled={busy || running} onClick={onPreview}>
            <IoEyeOutline aria-hidden />
            Check structure
          </button>
          <button type="submit" className={styles.primary} disabled={busy || running}>
            {running ? <IoRefresh aria-hidden /> : <IoSparklesOutline aria-hidden />}
            {running ? 'Import running…' : 'Start import'}
          </button>
          {file ? (
            <button
              type="button"
              className={styles.link}
              onClick={() => {
                setFile(null);
                if (fileInput.current) fileInput.current.value = '';
              }}
            >
              Remove file
            </button>
          ) : null}
        </div>
        {preview ? (
          <div className={styles.preview} aria-live="polite">
            <p>
              <strong>Found:</strong> {preview.stats.parts} parts, {preview.stats.scenes} scenes, {preview.stats.lines}{' '}
              lines{preview.stats.skippedFrontMatter ? ` (${preview.stats.skippedFrontMatter} front-matter lines skipped)` : ''}.
            </p>
            <p className={styles.muted}>
              {preview.parts.map((p) => `${p.label}: ${p.scenes.length}`).join(' · ')}
            </p>
            {preview.warnings.length > 0 ? (
              <ul className={styles.warnings}>
                {preview.warnings.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
      </form>
      )}
    </div>
  );
}
