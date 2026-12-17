import { Link } from 'react-router-dom';
import {
  IoArrowForward,
  IoBookOutline,
  IoCalendarOutline,
  IoDiceOutline,
  IoDocumentTextOutline,
  IoExtensionPuzzleOutline,
  IoGameControllerOutline,
  IoHelpBuoyOutline,
  IoLockClosed,
  IoSparklesOutline,
  IoTimerOutline,
  IoTrendingUpOutline,
} from 'react-icons/io5';
import { unlockedByLabel } from '../../../core/features';
import { Badge, Card, cx } from '../../../ui';
import type { ToolCardModel } from '../catalogue';
import { ASSIGNABLE_TOOLS } from '../catalogue';
import styles from './ToolCard.module.css';

const ICONS: Record<string, typeof IoDocumentTextOutline> = {
  create: IoDocumentTextOutline,
  plan: IoCalendarOutline,
  test: IoTimerOutline,
  discover: IoDiceOutline,
  challenge: IoExtensionPuzzleOutline,
  play: IoGameControllerOutline,
  bank: IoHelpBuoyOutline,
  target: IoTrendingUpOutline,
  tutor: IoSparklesOutline,
  book: IoBookOutline,
};

type ToolCardProps = {
  tool: ToolCardModel;
  assignHint?: boolean;
  /** A line under the way in — the free allowance left, where a tool has one (#563). */
  note?: string;
};

/**
 * One tool on the hub: icon tile, name, what it does, who it is for, and one way in.
 *
 * A tool that is switched on is a link — the whole card, so it is one target on a phone. A tool
 * that is not says Coming soon behind a lock and is not clickable at all (#189).
 *
 * A third state sits between them (#563): the tool is built and switched on, but this viewer's
 * plan does not include it. That is not a dead end, so the card stays clickable and goes to the
 * pricing page, saying which plan opens it — the same answer the API gives (402 `PLAN_REQUIRED`
 * naming the plans), so the card and the server never disagree.
 */
export function ToolCard({ tool, assignHint, note }: ToolCardProps) {
  const Icon = ICONS[tool.icon] ?? IoDocumentTextOutline;
  const locked = tool.lockedByPlan;
  const showAssign = Boolean(assignHint && ASSIGNABLE_TOOLS.has(tool.key) && !tool.comingSoon && !locked);

  const illustrated = Boolean(tool.art);
  const unlocks = unlockedByLabel(tool.unlockedBy);

  const actions = (
    <>
      {tool.comingSoon ? (
        <span className={styles.soonPill}>
          Coming soon
          <IoLockClosed aria-hidden />
        </span>
      ) : locked ? (
        <>
          <span className={styles.planPill}>
            <IoLockClosed aria-hidden />
            {unlocks ? `Included in ${unlocks}` : 'Included in a paid plan'}
          </span>
          <span className={cx(styles.action, illustrated && styles.actionButton, styles.actionLocked)}>
            Unlock this tool
            <IoArrowForward aria-hidden />
          </span>
        </>
      ) : (
        <span
          className={cx(
            styles.action,
            illustrated && styles.actionButton,
            illustrated && tool.tone && styles[`action-${tool.tone}`],
          )}
        >
          {tool.action}
          <IoArrowForward aria-hidden />
        </span>
      )}
      {note && !tool.comingSoon && <p className={styles.hint}>{note}</p>}
      {showAssign && <p className={styles.hint}>You can assign this to a class.</p>}
    </>
  );

  const body = (
    <>
      {illustrated && (
        <div className={cx(
          styles.scene,
          tool.tone && styles[`scene-${tool.tone}`],
          tool.art?.endsWith('.svg') && styles.sceneMark,
        )}>
          <img className={styles.sceneArt} src={tool.art} alt="" aria-hidden loading="lazy" />
          {!tool.comingSoon && !locked && (
            <span className={styles.live}>
              <span className={styles.liveDot} aria-hidden />
              Live
            </span>
          )}
          {locked && (
            <span className={styles.lockBadge}>
              <IoLockClosed aria-hidden />
              Locked
            </span>
          )}
        </div>
      )}
      <div className={styles.head}>
        <span className={cx(styles.tile, styles[`tile-${tool.category}`])} aria-hidden>
          <Icon />
        </span>
        <div className={styles.text}>
          <h3 className={styles.title}>{tool.title}</h3>
          <p className={styles.blurb}>{tool.blurb}</p>
          <p className={styles.tags}>
            {tool.tags.map((tag) => (
              <Badge key={tag} tone="neutral" outline className={styles.tag}>
                {tag}
              </Badge>
            ))}
          </p>
          {!illustrated && actions}
        </div>
      </div>
      {/* Under the artwork the way in spans the card, centred — not the text column beside the icon. */}
      {illustrated && <div className={styles.foot}>{actions}</div>}
    </>
  );

  if (tool.comingSoon) {
    return (
      <Card as="article" padding="none" className={cx(styles.card, styles.soon, illustrated && styles.illustrated)} aria-disabled="true">
        {body}
      </Card>
    );
  }

  if (locked) {
    return (
      <Card
        as="article"
        padding="none"
        interactive
        className={cx(styles.card, styles.locked, illustrated && styles.illustrated)}
      >
        {body}
        {/* Not a dead end: the one thing that opens this tool is a plan, so that is where it goes,
            naming the plan so the pricing page can open on it rather than at the top. */}
        <Link
          className={styles.stretch}
          to={tool.unlockedBy[0] ? `/pricing?plan=${encodeURIComponent(tool.unlockedBy[0])}` : '/pricing'}
          aria-label={
            unlocks
              ? `Unlock ${tool.title} with the ${unlocks} plan`
              : `Unlock ${tool.title} with a plan`
          }
        />
      </Card>
    );
  }

  return (
    <Card
      as="article"
      padding="none"
      interactive
      className={cx(styles.card, styles.enabled, illustrated && styles.illustrated)}
    >
      {body}
      {/* The whole card is the target, so it is one easy tap on a phone. */}
      <Link className={styles.stretch} to={tool.path} aria-label={`Open ${tool.title}`} />
    </Card>
  );
}
