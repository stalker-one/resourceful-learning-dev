import { useState } from 'react';
import type { KeyStageBand } from '../../core/keyStage/band';
import { toneFor } from '../subjectTone';
import { cx } from '../cx';
import { sceneKind, signLabel, type SceneKind } from './kind';
import styles from './Scene.module.css';

/**
 * The world a learning screen sits in (#972, moved into the kit for #982).
 *
 * It began behind the flashcards deck and now stands behind Test Me and the Roulette as well, so
 * it has moved out of that feature: a feature may not import another feature (`CLAUDE.md` rule 4),
 * and a copy per tool is three places for the same sky to drift apart.
 *
 * The study screen was a white card on a white page at every age, which is the same screen a
 * seven-year-old and a seventeen-year-old get. The team's mock-up for KS1 is a *place*: sky and
 * hills behind the card, a subject signpost, a cartoon prop, and the card floating in the middle
 * of it.
 *
 * **Drawn, not fetched.** Every bit of this is inline SVG and CSS tokens, for the same reason the
 * question pictures are (#911): a commissioned illustration is one file per subject per key stage —
 * thirty-odd images to make, ship, cache and keep in step — where a drawing recolours itself from
 * `ui/subjectTone` and costs nothing to download.
 *
 * Three treatments, because there are three audiences:
 *
 * | Level | Who | What they get |
 * |---|---|---|
 * | `junior` | KS1, KS2, Reception | The full scene: sky, sun, clouds, hills, a signpost and a mascot holding the subject's emblem |
 * | `lower`  | KS3 | The same sky and hills, quieter, no characters — one large faded emblem instead |
 * | `calm`   | GCSE, A Level | A tinted ground and nothing else. Somebody revising against the clock is not helped by a cartoon |
 *
 * The whole thing is `aria-hidden` and `pointer-events: none`: it carries no information the
 * words on the card do not, and it must never be between a learner and the card.
 */
export type SceneProps = {
  subject?: string | null;
  band: KeyStageBand;
  /** KS1 / KS2 — the audience the mock-up was drawn for. */
  early: boolean;
  className?: string;
  /**
   * A painted background to lay over the drawn one (#1021).
   *
   * The drawing below is the floor, not the ceiling: if this is given and the file loads, it
   * covers the vectors; if the file is missing or slow, the drawn scene is what is showing and
   * nothing has to change. That is why the SVG is still rendered rather than swapped out.
   */
  image?: string;
};

/** The emblem a subject wears: on the mascot at KS1/KS2, and alone and faded at KS3. */
function Emblem({ kind }: { kind: SceneKind }) {
  switch (kind) {
    case 'maths':
      return (
        <g className={styles.emblem}>
          <rect x="2" y="2" width="16" height="16" rx="4" className={styles.key} />
          <rect x="22" y="2" width="16" height="16" rx="4" className={styles.keyAlt} />
          <rect x="2" y="22" width="16" height="16" rx="4" className={styles.keyAlt} />
          <rect x="22" y="22" width="16" height="16" rx="4" className={styles.key} />
          <text x="10" y="15" className={styles.signGlyph}>+</text>
          <text x="30" y="15" className={styles.signGlyph}>&#8722;</text>
          <text x="10" y="35" className={styles.signGlyph}>&#215;</text>
          <text x="30" y="35" className={styles.signGlyph}>=</text>
        </g>
      );
    case 'biology':
      return (
        <g className={styles.emblem}>
          <path d="M34 6C16 6 6 16 6 32c16 2 28-8 28-26Z" className={styles.leaf} />
          <path d="M30 10 12 28" className={styles.vein} />
          <path d="M8 34 20 22" className={styles.vein} />
        </g>
      );
    case 'chemistry':
    case 'science':
      return (
        <g className={styles.emblem}>
          <path d="M16 4v12L6 32a4 4 0 0 0 3.5 6h21A4 4 0 0 0 34 32L24 16V4Z" className={styles.glass} />
          <path d="M13 4h14" className={styles.rim} />
          <circle cx="16" cy="30" r="3" className={styles.bubble} />
          <circle cx="24" cy="26" r="2" className={styles.bubble} />
        </g>
      );
    case 'physics':
      return (
        <g className={styles.emblem}>
          <circle cx="20" cy="20" r="4" className={styles.nucleus} />
          <ellipse cx="20" cy="20" rx="17" ry="7" className={styles.orbit} />
          <ellipse cx="20" cy="20" rx="17" ry="7" className={styles.orbit} transform="rotate(60 20 20)" />
          <ellipse cx="20" cy="20" rx="17" ry="7" className={styles.orbit} transform="rotate(-60 20 20)" />
        </g>
      );
    case 'english':
      return (
        <g className={styles.emblem}>
          <path d="M4 8h14c2 0 2 2 2 2v22s-1-2-3-2H4Z" className={styles.page} />
          <path d="M36 8H22c-2 0-2 2-2 2v22s1-2 3-2h13Z" className={styles.page} />
          <path d="M20 10v22" className={styles.spine} />
        </g>
      );
    case 'languages':
      return (
        <g className={styles.emblem}>
          <path d="M6 8h28a3 3 0 0 1 3 3v14a3 3 0 0 1-3 3H18l-9 7v-7H6a3 3 0 0 1-3-3V11a3 3 0 0 1 3-3Z" className={styles.page} />
          <text x="20" y="24" className={styles.letter}>A</text>
        </g>
      );
    case 'geography':
      return (
        <g className={styles.emblem}>
          <circle cx="20" cy="20" r="16" className={styles.globe} />
          <ellipse cx="20" cy="20" rx="7" ry="16" className={styles.orbit} />
          <path d="M4 20h32M7 11h26M7 29h26" className={styles.orbit} />
        </g>
      );
    case 'history':
      return (
        <g className={styles.emblem}>
          <path d="M8 4h24M8 36h24" className={styles.rim} />
          <path d="M11 4c0 9 9 11 9 16s-9 7-9 16h18c0-9-9-11-9-16s9-7 9-16Z" className={styles.glass} />
          <circle cx="20" cy="26" r="3" className={styles.bubble} />
        </g>
      );
    case 'computing':
      return (
        <g className={styles.emblem}>
          <rect x="5" y="7" width="30" height="20" rx="3" className={styles.page} />
          <path d="M2 31h36l-3 5H5Z" className={styles.glass} />
          <path d="M14 13l-4 4 4 4M26 13l4 4-4 4" className={styles.vein} />
        </g>
      );
    case 'arts':
      return (
        <g className={styles.emblem}>
          <path d="M20 4a16 16 0 1 0 0 32c3 0 3-3 2-5s0-5 3-5h5a6 6 0 0 0 6-6A16 16 0 0 0 20 4Z" className={styles.page} />
          <circle cx="13" cy="14" r="3" className={styles.key} />
          <circle cx="23" cy="11" r="3" className={styles.keyAlt} />
          <circle cx="11" cy="24" r="3" className={styles.keyAlt} />
        </g>
      );
    default:
      return (
        <g className={styles.emblem}>
          <rect x="4" y="10" width="22" height="28" rx="4" className={styles.page} transform="rotate(-8 15 24)" />
          <rect x="14" y="6" width="22" height="28" rx="4" className={styles.glass} transform="rotate(7 25 20)" />
        </g>
      );
  }
}

/** The painted board on a post, naming the subject — the left-hand prop in the mock-up. */
function Signpost({ label }: { label: string }) {
  return (
    <svg className={styles.sign} viewBox="0 0 112 126" role="presentation">
      <rect x="50" y="40" width="12" height="86" rx="4" className={styles.post} />
      <rect x="4" y="10" width="104" height="48" rx="10" className={styles.board} />
      <rect x="10" y="16" width="92" height="36" rx="7" className={styles.boardInner} />
      <text x="56" y="40" className={styles.signText}>
        {label}
      </text>
    </svg>
  );
}

/**
 * The subject's mascot: a friendly thing holding the emblem, waving.
 *
 * One body with ten emblems rather than ten characters — a drawn character per subject is ten
 * things to keep in style with each other, and the emblem is what tells a learner which world
 * they are in anyway.
 */
function Mascot({ kind }: { kind: SceneKind }) {
  return (
    <svg className={styles.mascot} viewBox="0 0 140 160" role="presentation">
      <ellipse cx="70" cy="152" rx="40" ry="7" className={styles.shadow} />
      {/* The waving arm, drawn before the body so it tucks behind it. */}
      <path d="M28 70 14 52" className={styles.arm} />
      <path d="M112 70 126 56" className={styles.arm} />
      <circle cx="12" cy="49" r="8" className={styles.hand} />
      <circle cx="128" cy="53" r="8" className={styles.hand} />
      <rect x="22" y="30" width="96" height="112" rx="26" className={styles.body} />
      <circle cx="54" cy="60" r="7" className={styles.eye} />
      <circle cx="86" cy="60" r="7" className={styles.eye} />
      <circle cx="56" cy="58" r="2.5" className={styles.glint} />
      <circle cx="88" cy="58" r="2.5" className={styles.glint} />
      <path d="M56 78q14 12 28 0" className={styles.smile} />
      <circle cx="38" cy="76" r="6" className={styles.cheek} />
      <circle cx="102" cy="76" r="6" className={styles.cheek} />
      <g transform="translate(50 92)">
        <Emblem kind={kind} />
      </g>
    </svg>
  );
}

function Clouds() {
  return (
    <svg className={styles.clouds} viewBox="0 0 400 90" preserveAspectRatio="none" role="presentation">
      <g className={styles.cloud}>
        <ellipse cx="54" cy="36" rx="30" ry="17" />
        <ellipse cx="84" cy="42" rx="24" ry="14" />
        <ellipse cx="28" cy="44" rx="20" ry="12" />
      </g>
      <g className={styles.cloud}>
        <ellipse cx="320" cy="26" rx="34" ry="18" />
        <ellipse cx="352" cy="33" rx="24" ry="13" />
        <ellipse cx="292" cy="34" rx="20" ry="11" />
      </g>
    </svg>
  );
}

function Hills() {
  return (
    <svg className={styles.hills} viewBox="0 0 400 150" preserveAspectRatio="none" role="presentation">
      <path d="M0 74Q58 26 128 62T268 54T400 80V150H0Z" className={styles.hillFar} />
      <path d="M0 102Q92 54 184 94T400 104V150H0Z" className={styles.hillNear} />
    </svg>
  );
}

function Sun() {
  return (
    <svg className={styles.sun} viewBox="0 0 80 80" role="presentation">
      <circle cx="40" cy="40" r="18" className={styles.sunBody} />
      <g className={styles.rays}>
        <path d="M40 8v8M40 64v8M8 40h8M64 40h8M17 17l6 6M57 57l6 6M63 17l-6 6M23 57l-6 6" />
      </g>
    </svg>
  );
}

export function Scene({ subject, band, early, className, image }: SceneProps) {
  const kind = sceneKind(subject);
  const tone = toneFor(subject, subject || 'flashcards');
  const level = band === 'focused' ? 'calm' : early ? 'junior' : 'lower';
  // A file that 404s or fails to decode takes the painted layer away and leaves the drawing.
  const [painted, setPainted] = useState(Boolean(image));
  /*
   * The drawing is the fallback, not an underlay (#1029).
   *
   * It used to render underneath every painted scene, on the theory that a slow or missing file
   * would then still leave a finished-looking screen. In practice the painted layer does not
   * always cover the box to the pixel, and the sun, the hills and the mascot showed through
   * around its edges — two different scenes on one screen. It is still exactly the fallback it
   * was: `onError` drops `painted` and the drawing comes straight back.
   */
  const drawn = !(image && painted);

  return (
    <div
      className={cx(styles.scene, styles[`tone-${tone}`], className)}
      data-level={level}
      data-kind={kind}
      data-tone={tone}
      aria-hidden="true"
      role="presentation"
    >
      {drawn && level !== 'calm' && <Hills />}
      {drawn && level === 'junior' && (
        <>
          <Clouds />
          <Sun />
          <Signpost label={signLabel(subject)} />
          <Mascot kind={kind} />
        </>
      )}
      {drawn && level === 'lower' && (
        <svg className={styles.watermark} viewBox="0 0 40 40" role="presentation">
          <Emblem kind={kind} />
        </svg>
      )}
      {image && painted ? (
        <img
          className={styles.painted}
          src={image}
          alt=""
          aria-hidden
          // Decorative and below everything: it must never hold up the question.
          loading="lazy"
          decoding="async"
          onError={() => setPainted(false)}
        />
      ) : null}
    </div>
  );
}
