/**
 * The scene each key stage card carries — premium 3D stills (#515).
 *
 * Files live in `/images/resources-hub/`. Chrome (backgrounds, borders, text, buttons) stays
 * on the tokens; the picture is decorative and takes an empty alt because the card heading
 * already names the stage.
 */
import type { HubKind } from './copy';
import styles from './ResourcesHub.module.css';

export const STAGE_ART: Record<HubKind, string> = {
  eyfs: '/images/resources-hub/eyfs.png',
  ks1: '/images/resources-hub/ks1.png',
  ks2: '/images/resources-hub/ks2.png',
  ks3: '/images/resources-hub/ks3.png',
  ks4: '/images/resources-hub/ks4.png',
  gcse: '/images/resources-hub/gcse.png',
  alevel: '/images/resources-hub/alevel.png',
  other: '/images/resources-hub/ks2.png',
};

export function StageArt({ kind }: { kind: HubKind }) {
  const src = STAGE_ART[kind] ?? STAGE_ART.other;
  return (
    <div className={styles.art} aria-hidden>
      <img className={styles.artImg} src={src} alt="" />
    </div>
  );
}
