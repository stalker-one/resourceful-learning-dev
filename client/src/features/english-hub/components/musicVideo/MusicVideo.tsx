import { IoFilmOutline } from 'react-icons/io5';
import { resolveAssetUrl } from '../../../../utils/api';
import { videoEmbedUrl } from '../../content/video';
import type { EnglishHubArticle, EnglishHubSection } from '../../types';
import { NotPublishedPanel } from '../NotPublishedPanel';
import { PageHeader } from '../study/PageHeader';
import page from '../study/StudyPage.module.css';
import styles from './MusicVideo.module.css';

type Props = {
  article: EnglishHubArticle;
  section: EnglishHubSection;
};

/** `/music-video` (#1001): the admin's link (YouTube / Vimeo) or uploaded file, with a title and intro. */
export function MusicVideo({ article, section }: Props) {
  const video = article.musicVideo;
  const file = video?.source === 'file' ? resolveAssetUrl(video.fileUrl) : '';
  const embed = !file && video ? videoEmbedUrl(video.linkUrl) : null;
  const title = video?.title.trim() || `${article.title}: the Music Video`;

  if (!file && !embed) {
    return (
      <NotPublishedPanel
        title={section.navLabel || 'Music Video'}
        articleTitle={`The music video for ${article.title}`}
        overviewHref={`/english-hub/${article.slug}/overview`}
      />
    );
  }

  return (
    <div className={page.root}>
      <PageHeader
        eyebrow={`${article.title} | Explore`}
        title="Music"
        accent="Video"
        lead={section.pageDescription || 'Watch and listen: the story told as a song.'}
        bannerUrl={section.bannerImageUrl || article.imageUrl}
        icon={<IoFilmOutline />}
      />
      <section className={styles.card} aria-labelledby="music-video-title">
        <h2 id="music-video-title" className={styles.title}>
          {title}
        </h2>
        {video?.intro.trim() ? <p className={styles.intro}>{video.intro}</p> : null}
        <div className={styles.player}>
          {file ? (
            <video className={styles.media} src={file} controls preload="metadata" aria-label={title} />
          ) : (
            <iframe
              className={styles.media}
              src={embed ?? undefined}
              title={title}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
              loading="lazy"
              referrerPolicy="strict-origin-when-cross-origin"
            />
          )}
        </div>
      </section>
    </div>
  );
}
