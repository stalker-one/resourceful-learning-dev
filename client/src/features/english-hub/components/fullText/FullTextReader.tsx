import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AppLoadingScreen } from '../../../../components/AppLoadingScreen';
import { useElementWidth } from '../../hooks/useElementWidth';
import { useFullText } from '../../hooks/useFullText';
import type { EnglishHubArticle, EnglishHubNavItem, EnglishHubSection } from '../../types';
import { NotPublishedPanel } from '../NotPublishedPanel';
import { ContentsDrawer } from './ContentsDrawer';
import { FullTextHeader } from './FullTextHeader';
import { NotePanel } from './NotePanel';
import { Overlay } from './Overlay';
import { SceneContents } from './SceneContents';
import { TEXT_SIZES, type ReaderMode } from './reader';
import { SceneReader } from './SceneReader';
import { SceneRecap } from './SceneRecap';
import styles from './FullTextReader.module.css';

const SIZE_KEY = 'englishHubTextSize';
/** Container width (px) at which the notes column sits beside the text; below it notes open in a sheet. */
const NOTES_COLUMN_MIN = 864; // 54rem, matches FullTextReader.module.css

function readSize(): number {
  try {
    const n = Number(window.localStorage.getItem(SIZE_KEY));
    return Number.isInteger(n) && n >= 0 && n < TEXT_SIZES.length ? n : 1;
  } catch {
    return 1;
  }
}

type Props = {
  article: EnglishHubArticle;
  nav: EnglishHubNavItem[];
  section: EnglishHubSection;
};

export function FullTextReader({ article, nav, section }: Props) {
  const [params] = useSearchParams();
  const fullText = useFullText(article.slug, params.get('scene'));
  const { status, parts, sceneKey, scene, readSceneKeys, totalScenes, markRead } = fullText;

  const { ref: rootRef, element: root, width } = useElementWidth<HTMLDivElement>();
  const notesBeside = width >= NOTES_COLUMN_MIN;

  // `?mode=analyse` lets other pages (Act by Act "Explore Full Analysis") open straight into a mode.
  const [mode, setMode] = useState<ReaderMode>(() => {
    const asked = params.get('mode');
    return asked === 'read' || asked === 'analyse' ? asked : 'understand';
  });
  const [sizeIndex, setSizeIndex] = useState(readSize);
  const [picked, setPicked] = useState<{ sceneKey: string | null; noteId: string | null }>({ sceneKey: null, noteId: null });
  const [sheetOpen, setSheetOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const notes = scene?.scene.notes ?? [];
  // A new scene opens on its first note so the panel is never empty in Understand / Analyse.
  const selectedNoteId = picked.sceneKey === sceneKey ? picked.noteId : (notes[0]?.id ?? null);
  const selectedNote = notes.find((n) => n.id === selectedNoteId) ?? null;

  const hrefFor = useCallback(
    (key: string) => `/english-hub/${article.slug}/full-text?scene=${encodeURIComponent(key)}`,
    [article.slug],
  );

  // Changing scene lands at the top of the reader, not wherever the last scene was scrolled to.
  const firstScene = useRef(true);
  useEffect(() => {
    if (!sceneKey) return;
    setSheetOpen(false);
    if (firstScene.current) {
      firstScene.current = false;
      return;
    }
    root?.scrollIntoView?.({ block: 'start' });
  }, [sceneKey, root]);

  function changeSize(next: number) {
    const clamped = Math.min(TEXT_SIZES.length - 1, Math.max(0, next));
    setSizeIndex(clamped);
    try {
      window.localStorage.setItem(SIZE_KEY, String(clamped));
    } catch {
      /* ignore */
    }
  }

  function changeMode(next: ReaderMode) {
    setMode(next);
    if (next === 'read') setSheetOpen(false);
  }

  function selectNote(noteId: string) {
    setPicked({ sceneKey, noteId });
    if (!notesBeside) setSheetOpen(true);
  }

  const closeSheet = useCallback(() => setSheetOpen(false), []);
  const closeDrawer = useCallback(() => setDrawerOpen(false), []);

  if (status === 'loading') return <AppLoadingScreen variant="section" />;
  if (status === 'missing') {
    return (
      <NotPublishedPanel
        title={section.navLabel || 'Read the full text'}
        articleTitle={article.title}
        overviewHref={`/english-hub/${article.slug}/overview`}
      />
    );
  }
  if (status === 'error') {
    return (
      <p className={styles.status} role="alert">
        {fullText.error || 'Could not load the text.'}
      </p>
    );
  }

  const partLabel =
    article.kind === 'novel' && parts.length === 1
      ? ''
      : (parts.find((p) => p.scenes.some((s) => s.key === sceneKey))?.label ?? '');

  return (
    <div ref={rootRef} className={styles.root}>
      <FullTextHeader article={article} section={section} readCount={readSceneKeys.length} totalScenes={totalScenes} />

      <div className={styles.columns}>
        <div className={styles.contentsCol}>
          <SceneContents parts={parts} currentKey={sceneKey} readSceneKeys={readSceneKeys} hrefFor={hrefFor} />
        </div>

        <div className={styles.readerCol}>
          {scene ? (
            <SceneReader
              data={scene}
              partLabel={partLabel}
              mode={mode}
              onModeChange={changeMode}
              sizeIndex={sizeIndex}
              onSizeChange={changeSize}
              selectedNoteId={selectedNoteId}
              onSelectNote={selectNote}
              prevHref={scene.prevSceneKey ? hrefFor(scene.prevSceneKey) : null}
              nextHref={scene.nextSceneKey ? hrefFor(scene.nextSceneKey) : null}
              onNext={() => sceneKey && markRead(sceneKey)}
              onOpenContents={() => setDrawerOpen(true)}
              loading={fullText.sceneLoading}
            />
          ) : fullText.error ? (
            <p className={styles.status} role="alert">
              {fullText.error}
            </p>
          ) : (
            <AppLoadingScreen variant="section" />
          )}
        </div>

        <aside className={styles.panelCol} aria-label="Notes">
          <NotePanel
            mode={mode}
            note={selectedNote}
            noteCount={notes.length}
            articleSlug={article.slug}
            onModeChange={changeMode}
            titleId="notes-column-title"
          />
        </aside>
      </div>

      {scene?.scene.recap ? <SceneRecap recap={scene.scene.recap} /> : null}

      {sheetOpen && !notesBeside && mode !== 'read' ? (
        <Overlay variant="sheet" labelledBy="notes-sheet-title" onClose={closeSheet}>
          <NotePanel
            mode={mode}
            note={selectedNote}
            noteCount={notes.length}
            articleSlug={article.slug}
            onModeChange={changeMode}
            onClose={closeSheet}
            titleId="notes-sheet-title"
          />
        </Overlay>
      ) : null}

      {drawerOpen ? (
        <ContentsDrawer
          articleTitle={article.title}
          articleSlug={article.slug}
          nav={nav}
          activeSectionKey={section.key}
          parts={parts}
          currentSceneKey={sceneKey}
          readSceneKeys={readSceneKeys}
          hrefFor={hrefFor}
          onClose={closeDrawer}
        />
      ) : null}
    </div>
  );
}
