import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import {
  IoAdd,
  IoArrowForward,
  IoBulbOutline,
  IoGameControllerOutline,
  IoLinkOutline,
  IoClose,
  IoDiceOutline,
  IoDocumentTextOutline,
  IoFlashOutline,
  IoTimeOutline,
  IoSearchOutline,
} from 'react-icons/io5';
import { useNavigate } from 'react-router-dom';
import { useSubjectLock } from '../../../core/features';
import { useLearningBand } from '../../../core/keyStage/useLearningBand';
import { Button, Card, EmptyState, Input, Scene, SegmentedChoice, SkeletonText, TileIcon, cx } from '../../../ui';
import { getProfile } from '../../../utils/profile';
import { ToolBanner } from '../../../ui/ToolBanner';
import { ToolBenefits, type ToolBenefit } from '../../../ui/ToolBanner/ToolBenefits';
import styles from '../components/Roulette.module.css';
import { useRouletteDraft } from '../hooks/useRouletteDraft';
import { SubjectGrid, subjectMark } from '../../../ui/CurriculumCards';
import { subjectTone } from '../../../ui/subjectTone';
import { topicMark, topicTone } from '../topics';
import {
  SEGMENT_COLOURS,
  addSegment,
  hasSegment,
  loadSegmentOptions,
  loadSubjectOptions,
  removeSegment,
  subjectIdsOf,
  surpriseWheel,
  type RouletteSubjectOption,
} from '../segments';
import { MAX_SEGMENTS, MIN_SEGMENTS, type WheelSegment } from '../types';

/**
 * Build your wheel: pick a subject, add the topics you want on it, spin (#198).
 *
 * A "topic" here is a curriculum unit — the grain the client's chips show — and the spin then
 * lands on one specific thing to revise inside whichever segment wins.
 */
/** What a spin can be: the engine turns the time into a task that fits it. */
/*
 * Each length carries its own colour, on the mark and on the tile once it is chosen (#981). The
 * tiles were marked but untoned, so picking one turned it the house blue whatever its icon said.
 */
const MINUTES = [
  {
    value: '5' as const,
    label: '5 minutes',
    description: 'Five quick questions',
    tone: 'teal' as const,
    icon: <TileIcon tone="teal"><IoFlashOutline /></TileIcon>,
  },
  {
    value: '10' as const,
    label: '10 minutes',
    description: 'Solve a problem properly',
    tone: 'blue' as const,
    icon: <TileIcon tone="blue"><IoTimeOutline /></TileIcon>,
  },
  {
    value: '20' as const,
    label: '20 minutes',
    description: 'A worksheet to work through',
    tone: 'violet' as const,
    icon: <TileIcon tone="violet"><IoDocumentTextOutline /></TileIcon>,
  },
];

/** The colour this subject takes on the wheel, so its tile here is the same one. */
function toneOf(subjectId: number, subjects: RouletteSubjectOption[] | null): string {
  const index = Math.max(0, (subjects ?? []).findIndex((item) => item.id === subjectId));
  return SEGMENT_COLOURS[index % SEGMENT_COLOURS.length];
}

/** Why a learner would spin at all — four pastel cards under the banner (#536). */
const BENEFITS: ToolBenefit[] = [
  {
    icon: IoGameControllerOutline,
    title: 'Turn revision into a game',
    text: 'Make practice fun and engaging',
    tone: 'blue',
  },
  {
    icon: IoBulbOutline,
    title: 'Discover topics you forget',
    text: 'Fill knowledge gaps',
    tone: 'violet',
  },
  {
    icon: IoLinkOutline,
    title: 'Links directly to Skill Quest',
    text: 'Jump straight into learning',
    tone: 'rose',
  },
  {
    icon: IoTimeOutline,
    title: 'Perfect for quick revision',
    text: 'Short, focused practice',
    tone: 'green',
  },
];

export default function RouletteBuildPage() {
  const navigate = useNavigate();
  // A wheel of subjects is the easiest way around a one-subject plan, so lock the rest (#562).
  const subjectLock = useSubjectLock();
  const { draft, setDraft } = useRouletteDraft();
  const [subjects, setSubjects] = useState<RouletteSubjectOption[] | null>(null);
  const [active, setActive] = useState<RouletteSubjectOption | null>(null);
  const [options, setOptions] = useState<WheelSegment[] | null>(null);
  const [query, setQuery] = useState('');
  const [error, setError] = useState<{ title: string; message: string } | null>(null);
  const [picking, setPicking] = useState(false);

  const profile = (getProfile() || {}) as { keyStage?: string; yearGroupName?: string };
  const keyStage = draft.keyStage || profile.keyStage || 'KS3';
  const yearGroup = draft.yearGroup || profile.yearGroupName || '';
  const chosen = draft.segments;
  // The first subject on the wheel sets the world; the year they are building for is the
  // fallback while the wheel is still empty.
  const { band, early, attrs } = useLearningBand({ keyStage, gradeName: yearGroup });

  useEffect(() => {
    const controller = new AbortController();
    loadSubjectOptions({ keyStage, yearGroup }, controller.signal)
      .then((rows) => {
        setSubjects(rows);
        setActive((current) => current ?? rows[0] ?? null);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setSubjects([]);
        setError({
          title: 'Could not load your subjects',
          message: err instanceof Error ? err.message : 'The curriculum service did not answer.',
        });
      });
    return () => controller.abort();
  }, [keyStage, yearGroup]);

  useEffect(() => {
    if (!active) return undefined;
    const controller = new AbortController();
    setOptions(null);
    loadSegmentOptions(active, { keyStage, yearGroup }, controller.signal)
      .then(setOptions)
      .catch(() => {
        if (!controller.signal.aborted) setOptions([]);
      });
    return () => controller.abort();
  }, [active, keyStage, yearGroup]);

  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!options) return null;
    return needle
      ? options.filter((option) => option.unitName.toLowerCase().includes(needle))
      : options;
  }, [options, query]);

  const update = (segments: WheelSegment[]) => {
    setError(null);
    setDraft((current) => ({
      ...current,
      segments,
      subjectIds: subjectIdsOf(segments),
      keyStage,
      yearGroup,
    }));
  };

  const spin = () => {
    if (chosen.length < MIN_SEGMENTS) {
      setError({
        title: `Add ${MIN_SEGMENTS - chosen.length} more`,
        message: `A wheel needs at least ${MIN_SEGMENTS} topics on it.`,
      });
      return;
    }
    setDraft((current) => ({ ...current, keyStage, yearGroup, seenTopicIds: [] }));
    navigate('/roulette/spin');
  };

  const full = chosen.length >= MAX_SEGMENTS;

  /** Fill the wheel from the learner's own subjects — the same helper the overview offers. */
  const surpriseMe = async () => {
    if (!subjects || subjects.length === 0) {
      setError({
        title: 'Nothing to pick from yet',
        message: 'Your year has no subjects in the curriculum yet.',
      });
      return;
    }
    setPicking(true);
    setError(null);
    try {
      const pools = await Promise.all(
        subjects.slice(0, 4).map((subject) => loadSegmentOptions(subject, { keyStage, yearGroup })),
      );
      const picked = surpriseWheel(pools.filter((pool) => pool.length > 0));
      if (picked.length === 0) {
        setError({
          title: 'Nothing to pick from yet',
          message: 'Those subjects have no topics for your year.',
        });
        return;
      }
      // Surprise me fills the wheel *and* spins it: a learner who did not want to choose does
      // not want to be handed a filled-in form either (#320).
      update(picked);
      setDraft((current) => ({ ...current, seenTopicIds: [] }));
      navigate('/roulette/spin');
    } catch (err: unknown) {
      setError({
        title: 'Could not build a wheel',
        message: err instanceof Error ? err.message : 'The curriculum service did not answer.',
      });
    } finally {
      setPicking(false);
    }
  };

  return (
    <div className={styles.page} {...attrs}>
      {/* The world this screen sits in (#982): the same sky, hills and subject props the
          flashcards deck gets — drawn, decorative, and behind everything. */}
      <Scene subject={chosen[0]?.subjectName} band={band} early={early} />

      {/* Clear left panel for type; no tip overlay; larger title like Past Papers (#473). */}
      <ToolBanner
        className={styles.heroBand}
        backTo="/tools"
        title="Revision"
        accent="Roulette"
        subtitle={`Spin the wheel and let us pick a topic for you. Choose ${MIN_SEGMENTS}–${MAX_SEGMENTS} topics below.`}
        image="/revision-roullett-new-bnr.png"
        clearCopy
        footer={<ToolBenefits items={BENEFITS} />}
      />

      <div className={styles.buildLayout}>
        <div className={styles.buildMain}>
          {subjects === null ? (
            <SkeletonText lines={2} />
          ) : subjects.length === 0 ? (
            <EmptyState
              title="No subjects for your year yet"
              description="The curriculum mirror has nothing for this key stage and year."
            />
          ) : (
            // The same cards the Worksheet Builder and Test Me use, rather than this tool's own
            // row of pill tabs: one subject, one look, whichever tool you came in through (#327).
            <SubjectGrid
              legend="Subject"
              subjects={subjects}
              value={active?.id}
              locked={subjectLock.locked}
              lockedHint={subjectLock.lockedHint}
              onPick={(subject) => {
                setQuery('');
                setActive(subject);
              }}
            />
          )}

          {active && (
            <Card padding="lg" className={styles.topicPanel}>
              <div className={styles.topicHead}>
                <h2 className={styles.topicTitle}>{`Choose topics (${active.name})`}</h2>
                <div className={styles.topicSearch}>
                  <IoSearchOutline className={styles.topicSearchIcon} aria-hidden />
                  <Input
                    type="search"
                    label={`Search ${active.name} topics`}
                    labelHidden
                    value={query}
                    placeholder="Search topics…"
                    onChange={(event) => setQuery(event.target.value)}
                    className={styles.topicSearchInput}
                  />
                </div>
              </div>

              {shown === null ? (
                <SkeletonText lines={3} />
              ) : shown.length === 0 ? (
                <p className={styles.hint}>
                  {query ? `No topics match “${query}”.` : 'No topics for this subject yet.'}
                </p>
              ) : (
                <ul className={styles.topicGrid}>
                  {shown.map((option) => {
                    const on = hasSegment(chosen, option.unitId);
                    return (
                      <li key={option.unitId}>
                        <button
                          type="button"
                          className={cx(styles.topicChip, on && styles.topicChipOn)}
                          style={{ '--tone': toneOf(option.subjectId, subjects) } as CSSProperties}
                          aria-pressed={on}
                          disabled={!on && full}
                          onClick={() =>
                            update(
                              on
                                ? removeSegment(chosen, option.unitId)
                                : addSegment(chosen, option),
                            )
                          }
                        >
                          <span
                            className={styles.topicChipIcon}
                            data-tone={topicTone(option.unitName) ?? subjectTone(option.subjectName)}
                            aria-hidden
                          >
                            {topicMark(option.unitName) ?? subjectMark(option.subjectName)}
                          </span>
                          <span className={styles.topicChipText}>
                            {/* The subject is the tab above this grid, so a line repeating it on
                                every card said nothing twenty times over. */}
                            <span className={styles.topicChipName}>{option.unitName}</span>
                          </span>
                          <span className={styles.topicChipAdd} aria-hidden>
                            {on ? <IoClose /> : <IoAdd />}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
              {full && <p className={styles.hint}>{`That is ${MAX_SEGMENTS} — the wheel is full.`}</p>}
            </Card>
          )}

          {error && <EmptyState tone="error" title={error.title} description={error.message} />}
        </div>

        <aside className={styles.selected}>
          <Card padding="lg" className={styles.selectedCard}>
            <div className={styles.selectedHead}>
              <h2 className={styles.selectedTitle}>
                Selected <span className={styles.selectedCount}>{`(${chosen.length}/${MAX_SEGMENTS})`}</span>
              </h2>
              {chosen.length > 0 && (
                <button type="button" className={styles.clearAll} onClick={() => update([])}>
                  Clear all
                </button>
              )}
            </div>

            {chosen.length === 0 ? (
              <p className={styles.hint}>Nothing on the wheel yet. Add a topic to get started.</p>
            ) : (
              <ul className={styles.selectedList}>
                {chosen.map((segment) => (
                  <li
                    key={segment.unitId}
                    className={styles.selectedItem}
                    style={{ '--tone': toneOf(segment.subjectId, subjects) } as CSSProperties}
                  >
                    <span
                      className={styles.selectedIcon}
                      data-tone={topicTone(segment.unitName) ?? subjectTone(segment.subjectName)}
                      aria-hidden
                    >
                      {topicMark(segment.unitName) ?? subjectMark(segment.subjectName)}
                    </span>
                    <span className={styles.selectedText}>
                      <span className={styles.selectedName}>{segment.unitName}</span>
                      {/* Here the subject does earn its line: the wheel mixes them. */}
                      <span className={styles.selectedWhat}>{segment.subjectName}</span>
                    </span>
                    <button
                      type="button"
                      className={styles.remove}
                      aria-label={`Remove ${segment.unitName}`}
                      onClick={() => update(removeSegment(chosen, segment.unitId))}
                    >
                      <IoClose aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            {chosen.length > 0 && !full && (
              <p className={styles.selectedRoom}>
                {`Room for ${MAX_SEGMENTS - chosen.length} more.`}
              </p>
            )}
          </Card>

          <Button
            size="lg"
            block
            className={styles.spinCta}
            trailingIcon={<IoArrowForward />}
            disabled={chosen.length < MIN_SEGMENTS}
            onClick={spin}
          >
            Spin the wheel
          </Button>

          {/* One tile per row. The design draws this rail's choices three across, but these tiles
              put their icon beside the label rather than above it, so at a third of the rail the
              text runs straight out of the tile — tried at three columns and measured. A wider
              rail did not save it; a different tile would, and that is a change to the kit. */}
          <Card padding="md" className={styles.minutesCard}>
            <SegmentedChoice
              label="How long have you got?"
              hint="The wheel sets a task that fits the time."
              options={MINUTES}
              value={String(draft.minutes)}
              columns={1}
              onChange={(value) =>
                setDraft((current) => ({ ...current, minutes: Number(value) as 5 | 10 | 20 }))
              }
            />
          </Card>

          <Card padding="md" className={styles.surprise}>
            <span className={styles.surpriseIcon} aria-hidden><IoDiceOutline /></span>
            <div className={styles.surpriseText}>
              <strong>Not sure?</strong>
              <span>Let us pick a wheel for you.</span>
            </div>
            <Button variant="secondary" loading={picking} onClick={() => void surpriseMe()}>
              Surprise me
            </Button>
          </Card>
        </aside>
      </div>
    </div>
  );
}
