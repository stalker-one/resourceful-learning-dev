import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  IoAlertCircleOutline,
  IoCheckmarkCircle,
  IoCloudUploadOutline,
  IoCreateOutline,
  IoOpenOutline,
  IoPencilOutline,
  IoTrashOutline,
} from 'react-icons/io5';
import {
  deleteSectionContent,
  getAdminSections,
  getSectionContent,
  patchSection,
  saveSectionData,
  setSectionPublished,
  type SectionContentState,
} from '../../api';
import { IMPORTABLE_SECTIONS, type ImportableSection } from '../../content/templates';
import type { EnglishHubSection } from '../../types';
import { cx } from '../../../../ui/cx';
import { ContentEditor } from './ContentEditor';
import { LEARNER_PATH, summary } from './sectionInfo';
import styles from './FullTextAdmin.module.css';

type Props = {
  article: { id: string; title: string; slug: string };
  section: ImportableSection;
  /** Opens "Upload Content with AI" for this page. */
  onUpload: (section: ImportableSection) => void;
};

/**
 * One study page's content, for admins (#989): what the AI filled from its document, as a form to
 * check and edit (pictures included), then Publish. Documents are uploaded on "Upload Content with
 * AI"; learners see this page's content only once it is published.
 */
export function SectionContentAdmin({ article, section, onUpload }: Props) {
  const [state, setState] = useState<SectionContentState | null>(null);
  const [draft, setDraft] = useState<Record<string, unknown> | null>(null);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const label = IMPORTABLE_SECTIONS.find((s) => s.key === section)?.label ?? section;

  // The page's sidebar entry, so its name can be changed (e.g. "Act by act" → "Stave by stave", #964).
  // The final quiz has no sidebar entry of its own.
  const [navSection, setNavSection] = useState<EnglishHubSection | null>(null);
  const [navLabel, setNavLabel] = useState('');

  const load = useCallback(async () => {
    try {
      const next = await getSectionContent(article.id, section);
      setState(next);
      setDraft(next.data);
      setDirty(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load this page');
    }
  }, [article.id, section]);

  useEffect(() => {
    setState(null);
    setDraft(null);
    setError(null);
    setNotice(null);
    void load();
  }, [load]);

  useEffect(() => {
    let live = true;
    setNavSection(null);
    getAdminSections(article.id)
      .then(({ sections }) => {
        if (!live) return;
        const found = sections.find((s) => s.key === section) ?? null;
        setNavSection(found);
        setNavLabel(found?.navLabel ?? '');
      })
      .catch(() => {
        // Renaming is optional; the editor works without it.
      });
    return () => {
      live = false;
    };
  }, [article.id, section]);

  async function run(action: () => Promise<void>, done?: string) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await action();
      if (done) setNotice(done);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setBusy(false);
    }
  }

  function onSave() {
    if (!draft) return;
    void run(async () => {
      const saved = await saveSectionData(article.id, section, draft);
      setState(saved);
      setDraft(saved.data);
      setDirty(false);
    }, 'Saved');
  }

  function onRename(event: FormEvent) {
    event.preventDefault();
    if (!navSection || !navLabel.trim()) return;
    void run(async () => {
      const saved = await patchSection(navSection.id, { navLabel: navLabel.trim() });
      setNavSection(saved);
      setNavLabel(saved.navLabel);
    }, 'Name saved');
  }

  const running = state?.import.status === 'running';
  const published = state?.status === 'published';
  // A new upload is a draft, but the last published version stays on the site until this one replaces it.
  const olderLive = !published && Boolean(state?.liveOnSite);

  return (
    <div className={styles.root}>
      <header className={styles.head}>
        <div>
          <h2 className={styles.title}>{label}</h2>
          <p className={styles.lead}>
            Check what the AI filled in for {article.title}, change anything, add pictures, then publish. Learners see
            this page only once it is published.
          </p>
        </div>
        {state?.hasContent ? (
          <span className={cx(styles.badge, published ? styles.badgeLive : styles.badgeDraft)}>
            {published ? 'Published' : 'Draft'}
          </span>
        ) : null}
      </header>

      {error ? (
        <p className={styles.error} role="alert">
          <IoAlertCircleOutline aria-hidden />
          {error}
        </p>
      ) : null}
      {notice ? (
        <p className={styles.muted} role="status">
          <IoCheckmarkCircle aria-hidden /> {notice}
        </p>
      ) : null}

      {navSection ? (
        <form className={styles.card} onSubmit={onRename} aria-labelledby="section-name">
          <h3 id="section-name" className={styles.cardTitle}>
            <IoPencilOutline aria-hidden />
            Page name
          </h3>
          <div className={styles.row}>
            <label className={styles.field}>
              <span>Sidebar name</span>
              <input value={navLabel} maxLength={80} required onChange={(e) => setNavLabel(e.target.value)} />
            </label>
          </div>
          <div className={styles.actions}>
            <button
              type="submit"
              className={styles.secondary}
              disabled={busy || !navLabel.trim() || navLabel.trim() === navSection.navLabel}
            >
              Save name
            </button>
          </div>
        </form>
      ) : null}

      {state && !state.hasContent && !running ? (
        <section className={styles.card} aria-label="Nothing uploaded yet">
          <p className={styles.muted}>Nothing has been uploaded for this page yet.</p>
          <div className={styles.actions}>
            <button type="button" className={styles.primary} onClick={() => onUpload(section)}>
              <IoCloudUploadOutline aria-hidden /> Upload Content with AI
            </button>
          </div>
        </section>
      ) : null}

      {running ? (
        <section className={styles.card} aria-label="Upload in progress">
          <progress className={styles.bar} max={100} value={state?.import.percent ?? 0} aria-label="Upload progress" />
          <p className={styles.muted}>
            The AI is still reading {state?.import.source || 'the document'} ({state?.import.percent ?? 0}%).
          </p>
          <div className={styles.actions}>
            <button type="button" className={styles.secondary} onClick={() => void load()}>
              Check again
            </button>
          </div>
        </section>
      ) : null}

      {state?.import.status === 'failed' ? (
        <p className={styles.error} role="alert">
          <IoAlertCircleOutline aria-hidden />
          The last upload failed: {state.import.error || 'unknown error'}
        </p>
      ) : null}

      {state?.hasContent && !running && draft ? (
        <>
          <section className={styles.card} aria-labelledby="section-review">
            <div className={styles.cardHead}>
              <h3 id="section-review" className={styles.cardTitle}>
                <IoCheckmarkCircle aria-hidden />
                {published
                  ? 'Live on the site'
                  : olderLive
                    ? 'New draft — learners still see the last published version'
                    : 'Draft — not on the site yet'}
              </h3>
              <div className={styles.actions}>
                <a
                  className={styles.secondary}
                  href={`/english-hub/${article.slug}/${LEARNER_PATH[section]}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  <IoOpenOutline aria-hidden />
                  Open learner page
                </a>
                {published ? (
                  <button
                    type="button"
                    className={styles.secondary}
                    disabled={busy}
                    onClick={() => void run(async () => setState(await setSectionPublished(article.id, section, false)), 'Unpublished')}
                  >
                    Unpublish
                  </button>
                ) : (
                  <button
                    type="button"
                    className={styles.primary}
                    disabled={busy || dirty}
                    title={dirty ? 'Save your changes first' : undefined}
                    onClick={() => void run(async () => setState(await setSectionPublished(article.id, section, true)), 'Published')}
                  >
                    <IoCheckmarkCircle aria-hidden />
                    {olderLive ? 'Publish to replace it' : 'Publish'}
                  </button>
                )}
                <button
                  type="button"
                  className={styles.danger}
                  disabled={busy}
                  onClick={() => {
                    if (!window.confirm(`Delete the ${label.toLowerCase()} content?`)) return;
                    void run(async () => {
                      await deleteSectionContent(article.id, section);
                      await load();
                    }, 'Deleted');
                  }}
                >
                  <IoTrashOutline aria-hidden />
                  Delete
                </button>
              </div>
            </div>
            <p className={styles.muted}>
              {summary(state.data) || 'Content'}
              {state.import.source ? ` — from ${state.import.source}` : ''}
            </p>
            {state.warnings.length > 0 ? (
              <ul className={styles.warnings} aria-label="Upload warnings">
                {state.warnings.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            ) : null}
          </section>

          <section className={styles.card} aria-labelledby="section-edit">
            <div className={styles.cardHead}>
              <h3 id="section-edit" className={styles.cardTitle}>
                <IoCreateOutline aria-hidden />
                Edit content
              </h3>
              <div className={styles.actions}>
                {dirty ? (
                  <button type="button" className={styles.secondary} disabled={busy} onClick={() => void load()}>
                    Discard changes
                  </button>
                ) : null}
                <button type="button" className={styles.primary} disabled={busy || !dirty} onClick={onSave}>
                  Save changes
                </button>
              </div>
            </div>
            <ContentEditor
              value={draft}
              onChange={(next) => {
                setDraft(next);
                setDirty(true);
              }}
            />
          </section>
        </>
      ) : null}
    </div>
  );
}
