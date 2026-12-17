import { useEffect, useMemo, useState } from 'react';
import { resolveAssetUrl } from '../../../utils/api.js';
import { getGoogleSlidesThumbnailUrls } from '../../../utils/googleSlides.js';

/**
 * Overview preview candidates, slide-first (#784).
 *
 * A leftover brand `overviewImageUrl` used to win over the PowerPoint’s first slide. When slides
 * exist we try those thumbnails first and only fall back to the manual overview image.
 */
export function buildLessonOverviewCandidates(manualUrl?: string, slideUrl?: string): string[] {
  const list: string[] = [];
  if (slideUrl) list.push(...getGoogleSlidesThumbnailUrls(slideUrl));
  if (manualUrl) list.push(resolveAssetUrl(manualUrl));
  return [...new Set(list.filter(Boolean))];
}

export function LessonOverviewPreview({
  manualUrl,
  slideUrl,
  topicName,
}: {
  manualUrl?: string;
  slideUrl?: string;
  topicName?: string;
}) {
  const candidates = useMemo(
    () => buildLessonOverviewCandidates(manualUrl, slideUrl),
    [manualUrl, slideUrl],
  );

  const [index, setIndex] = useState(0);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    setIndex(0);
    setHidden(false);
  }, [candidates]);

  if (hidden || !candidates.length) return null;

  const src = candidates[index];
  if (!src) return null;

  return (
    <div className="w-full mb-8 rounded-2xl overflow-hidden border border-ink/10 shadow-lg bg-white">
      <img
        src={src}
        alt={`${topicName} lesson preview`}
        className="w-full h-auto object-contain max-h-[420px] bg-milk"
        referrerPolicy="no-referrer"
        onError={() => {
          if (index + 1 < candidates.length) {
            setIndex((i) => i + 1);
          } else {
            setHidden(true);
          }
        }}
      />
    </div>
  );
}
