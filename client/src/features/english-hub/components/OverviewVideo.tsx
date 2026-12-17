import {
  IoBookOutline,
  IoBulbOutline,
  IoMusicalNotesOutline,
  IoPlayCircleOutline,
} from 'react-icons/io5';
import type { OverviewVideoData } from '../types';
import { youtubeVideoId } from '../types';
import styles from './OverviewVideo.module.css';

type Props = {
  video: OverviewVideoData;
};

const ICONS = {
  play: IoPlayCircleOutline,
  book: IoBookOutline,
  bulb: IoBulbOutline,
} as const;

export function OverviewVideo({ video }: Props) {
  const id = youtubeVideoId(video.youtubeUrl);
  if (!video.enabled || !id) return null;

  const title = video.title.trim() || 'Watch this video';
  const description = video.description.trim();
  const highlights = video.highlights.filter((h) => h.title.trim());

  return (
    <section className={styles.wrap} aria-labelledby="overview-video">
      <div className={styles.copy}>
        <header className={styles.head}>
          <span className={styles.badge} aria-hidden>
            <IoMusicalNotesOutline />
          </span>
          <h2 id="overview-video">{title}</h2>
        </header>
        {description ? <p className={styles.lead}>{description}</p> : null}
        {highlights.length > 0 ? (
          <ul className={styles.highlights}>
            {highlights.map((item) => {
              const Icon = ICONS[item.icon] || IoPlayCircleOutline;
              return (
                <li key={`${item.title}-${item.icon}`} className={styles.highlight}>
                  <span className={styles.highlightIcon} aria-hidden>
                    <Icon />
                  </span>
                  <div>
                    <p className={styles.highlightTitle}>{item.title}</p>
                    {item.description ? (
                      <p className={styles.highlightBody}>{item.description}</p>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        ) : null}
      </div>

      <div className={styles.player}>
        <iframe
          className={styles.iframe}
          src={`https://www.youtube-nocookie.com/embed/${id}`}
          title={title}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowFullScreen
          loading="lazy"
          referrerPolicy="strict-origin-when-cross-origin"
        />
      </div>
    </section>
  );
}
