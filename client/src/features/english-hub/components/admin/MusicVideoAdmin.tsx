import { useState, type FormEvent } from 'react';
import { patchArticle, removeMusicVideoFile, uploadMusicVideoFile } from '../../api';
import { videoEmbedUrl } from '../../content/video';
import type { EnglishHubArticle, MusicVideoData } from '../../types';
import { emptyMusicVideo } from '../../types';
import { MusicVideo } from '../musicVideo/MusicVideo';
import styles from './MusicVideoAdmin.module.css';

type Props = {
  article: EnglishHubArticle;
  /** After a save or upload, so the page's list of texts has the new article. */
  onSaved: (article: EnglishHubArticle) => void;
};

/** 100 MB, as the server and the host's proxy allow. */
const MAX_BYTES = 100 * 1024 * 1024;

/**
 * The Music Video page (#1001): a title, a short intro and the video, either a YouTube / Vimeo
 * link or an uploaded MP4 / WebM file. The admin picks which one learners see.
 */
export function MusicVideoAdmin({ article, onSaved }: Props) {
  const [video, setVideo] = useState<MusicVideoData>({ ...emptyMusicVideo(), ...(article.musicVideo ?? {}) });
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState<'' | 'saving' | 'uploading' | 'removing'>('');
  const [error, setError] = useState('');
  const [note, setNote] = useState('');

  function saved(next: EnglishHubArticle, message: string) {
    setVideo({ ...emptyMusicVideo(), ...(next.musicVideo ?? {}) });
    setNote(message);
    onSaved(next);
  }

  async function run(kind: 'saving' | 'uploading' | 'removing', work: () => Promise<void>) {
    setBusy(kind);
    setError('');
    setNote('');
    try {
      await work();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That did not save. Try again.');
    } finally {
      setBusy('');
    }
  }

  function onSave(event: FormEvent) {
    event.preventDefault();
    if (video.source === 'link' && video.linkUrl.trim() && !videoEmbedUrl(video.linkUrl)) {
      setError('Paste a YouTube or Vimeo link.');
      return;
    }
    if (video.source === 'file' && !video.fileUrl) {
      setError('Upload a video file first, or choose the link.');
      return;
    }
    void run('saving', async () => {
      const next = await patchArticle(article.id, {
        musicVideo: { title: video.title, intro: video.intro, source: video.source, linkUrl: video.linkUrl.trim() },
      });
      saved(next, 'Saved. Learners see it on the Music Video page.');
    });
  }

  function onUpload() {
    if (!file) return;
    if (file.size > MAX_BYTES) {
      setError('The video is too large (max 100 MB).');
      return;
    }
    void run('uploading', async () => {
      const next = await uploadMusicVideoFile(article.id, file);
      setFile(null);
      saved(next, 'Uploaded. Learners now see this video.');
    });
  }

  function onRemove() {
    void run('removing', async () => {
      saved(await removeMusicVideoFile(article.id), 'The file is removed; the page uses the link.');
    });
  }

  const preview: EnglishHubArticle = { ...article, musicVideo: video };
  const section = {
    id: 'preview',
    articleId: article.id,
    key: 'music-video',
    navGroup: 'explore' as const,
    navLabel: 'Music Video',
    icon: 'video',
    pageEyebrow: 'EXPLORE',
    pageTitle: 'Music Video',
    pageDescription: '',
    bannerImageUrl: '',
    sortOrder: 65,
    published: true,
  };

  return (
    <div className={styles.layout}>
      <form className={styles.form} onSubmit={onSave}>
        <h2 className={styles.heading}>Music Video</h2>
        <p className={styles.lead}>
          The Music Video page in the learner sidebar. Paste a YouTube or Vimeo link, or upload a video file, and choose
          which one learners see.
        </p>

        <label className={styles.field}>
          <span>Title</span>
          <input
            value={video.title}
            maxLength={120}
            placeholder={`${article.title}: the Music Video`}
            onChange={(e) => setVideo({ ...video, title: e.target.value })}
          />
        </label>
        <label className={styles.field}>
          <span>Short intro</span>
          <textarea
            value={video.intro}
            maxLength={600}
            rows={3}
            placeholder="A line or two about the song."
            onChange={(e) => setVideo({ ...video, intro: e.target.value })}
          />
        </label>

        <fieldset className={styles.sources}>
          <legend>Learners see</legend>
          <label className={styles.choice}>
            <input
              type="radio"
              name="music-video-source"
              checked={video.source === 'link'}
              onChange={() => setVideo({ ...video, source: 'link' })}
            />
            The link
          </label>
          <label className={styles.choice}>
            <input
              type="radio"
              name="music-video-source"
              checked={video.source === 'file'}
              onChange={() => setVideo({ ...video, source: 'file' })}
            />
            The uploaded file
          </label>
        </fieldset>

        <label className={styles.field}>
          <span>YouTube or Vimeo link</span>
          <input
            value={video.linkUrl}
            maxLength={300}
            placeholder="https://www.youtube.com/watch?v=…"
            onChange={(e) => setVideo({ ...video, linkUrl: e.target.value })}
          />
        </label>

        <div className={styles.field}>
          <span>Video file (MP4 or WebM, up to 100 MB)</span>
          {video.fileUrl ? (
            <p className={styles.current}>
              A file is uploaded.{' '}
              <button type="button" className={styles.link} onClick={onRemove} disabled={busy !== ''}>
                {busy === 'removing' ? 'Removing…' : 'Remove it'}
              </button>
            </p>
          ) : null}
          <div className={styles.upload}>
            <input
              type="file"
              accept="video/mp4,video/webm"
              aria-label="Video file"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
            <button type="button" className={styles.secondary} onClick={onUpload} disabled={!file || busy !== ''}>
              {busy === 'uploading' ? 'Uploading…' : 'Upload video'}
            </button>
          </div>
        </div>

        {error ? (
          <p role="alert" className={styles.error}>
            {error}
          </p>
        ) : null}
        {note ? (
          <p role="status" className={styles.note}>
            {note}
          </p>
        ) : null}

        <button type="submit" className={styles.primary} disabled={busy !== ''}>
          {busy === 'saving' ? 'Saving…' : 'Save Music Video'}
        </button>
      </form>

      <div className={styles.preview} aria-label="Preview">
        <p className={styles.previewTitle}>Preview</p>
        <MusicVideo article={preview} section={section} />
      </div>
    </div>
  );
}
