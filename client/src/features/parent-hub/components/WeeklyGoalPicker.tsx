import { useState } from 'react';
import {
  IoCalendarOutline,
  IoCheckmarkCircle,
  IoChevronDown,
  IoChevronUp,
  IoLeafOutline,
  IoRemove,
  IoAdd,
  IoRocketOutline,
  IoSettingsOutline,
  IoStarOutline,
} from 'react-icons/io5';
import { Button } from '../../../ui';
import { cx } from '../../../ui/cx';
import { firstName } from '../format';
import {
  CUSTOM_GOAL_MAX,
  CUSTOM_GOAL_MIN,
  CUSTOM_GOAL_STEP,
  clampCustomMinutes,
  formatDailyHint,
  formatDurationParts,
  formatSuggestedRoutine,
  formatWeeklyHours,
  matchPreset,
  presetsForYearGroup,
  recommendedMinutes,
  type GoalPresetId,
} from '../weeklyGoals';
import styles from './WeeklyGoalPicker.module.css';

const ICONS = {
  habit: IoLeafOutline,
  consistent: IoStarOutline,
  push: IoRocketOutline,
} as const;

const BADGE_CLASS = {
  habit: styles.badgeHabit,
  consistent: styles.badgeConsistent,
  push: styles.badgePush,
} as const;

const ICON_CLASS = {
  habit: styles.habit,
  consistent: styles.consistent,
  push: styles.push,
} as const;

type Props = {
  childName: string;
  yearGroup: string;
  value: number;
  onChange: (minutes: number) => void;
};

export function WeeklyGoalPicker({ childName, yearGroup, value, onChange }: Props) {
  const presets = presetsForYearGroup(yearGroup);
  const matched = matchPreset(yearGroup, value);
  const [customOpen, setCustomOpen] = useState(matched === 'custom');
  const [draft, setDraft] = useState(() =>
    clampCustomMinutes(matched === 'custom' ? value : recommendedMinutes(yearGroup)),
  );
  const who = childName.trim() ? firstName(childName) : 'they';

  const openCustom = () => {
    setDraft(clampCustomMinutes(matched === 'custom' ? value : recommendedMinutes(yearGroup)));
    setCustomOpen(true);
  };

  const toggleCustom = () => {
    if (customOpen) {
      setCustomOpen(false);
      return;
    }
    openCustom();
  };

  const selectPreset = (id: GoalPresetId) => {
    const preset = presets.find((p) => p.id === id);
    if (!preset) return;
    setCustomOpen(false);
    onChange(preset.minutes);
  };

  const nudge = (delta: number) => {
    setDraft((current) => clampCustomMinutes(current + delta));
  };

  const applyCustom = () => {
    const next = clampCustomMinutes(draft);
    setDraft(next);
    onChange(next);
    setCustomOpen(true);
  };

  return (
    <fieldset className={styles.section}>
      <legend className={styles.heading}>
        <span className={styles.headingIcon} aria-hidden>
          <IoCalendarOutline />
        </span>
        Weekly learning goal
      </legend>
      <p className={styles.prompt}>
        How much time should {who} aim for each week?
      </p>

      <div className={styles.grid} role="radiogroup" aria-label="Weekly learning goal">
        {presets.map((preset) => {
          const Icon = ICONS[preset.id];
          const selected = matched === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              role="radio"
              aria-checked={selected}
              className={cx(styles.card, selected && styles.selected)}
              onClick={() => selectPreset(preset.id)}
            >
              {selected && (
                <span className={styles.check} aria-hidden>
                  <IoCheckmarkCircle />
                </span>
              )}
              <span className={cx(styles.icon, ICON_CLASS[preset.id])} aria-hidden>
                <Icon />
              </span>
              <p className={styles.cardTitle}>{preset.title}</p>
              <p className={styles.hours}>{formatWeeklyHours(preset.minutes)}</p>
              <p className={styles.daily}>{formatDailyHint(preset.minutes)}</p>
              <span className={cx(styles.badge, BADGE_CLASS[preset.id])}>{preset.badge}</span>
            </button>
          );
        })}
      </div>

      <div className={cx(styles.customShell, customOpen && styles.customShellOpen)}>
        <button
          type="button"
          className={cx(styles.custom, matched === 'custom' && styles.customSelected)}
          onClick={toggleCustom}
          aria-expanded={customOpen}
        >
          <span className={styles.customIcon} aria-hidden>
            <IoSettingsOutline />
          </span>
          <span className={styles.customCopy}>
            <strong>Custom goal</strong>
            <span>
              {matched === 'custom'
                ? formatWeeklyHours(value)
                : 'Set a different weekly target'}
            </span>
          </span>
          <span className={styles.chevron} aria-hidden>
            {customOpen ? <IoChevronUp /> : <IoChevronDown />}
          </span>
        </button>

        {customOpen && (
          <div className={styles.customPanel}>
            <p className={styles.customPrompt}>
              Choose how many hours {who} should aim to learn each week.
            </p>

            <p className={styles.stepperLabel} id="weekly-target-label">Weekly target</p>
            <div className={styles.stepper} role="group" aria-labelledby="weekly-target-label">
              <button
                type="button"
                className={styles.stepperBtn}
                aria-label="Decrease by 30 minutes"
                disabled={draft <= CUSTOM_GOAL_MIN}
                onClick={() => nudge(-CUSTOM_GOAL_STEP)}
              >
                <IoRemove aria-hidden />
              </button>
              <p className={styles.stepperValue} aria-live="polite">
                {formatDurationParts(draft)}
              </p>
              <button
                type="button"
                className={styles.stepperBtn}
                aria-label="Increase by 30 minutes"
                disabled={draft >= CUSTOM_GOAL_MAX}
                onClick={() => nudge(CUSTOM_GOAL_STEP)}
              >
                <IoAdd aria-hidden />
              </button>
            </div>
            <p className={styles.stepperHint}>
              Choose in 30 minute intervals (min 30 minutes, max 20 hours).
            </p>

            <div className={styles.routine}>
              <span className={styles.routineIcon} aria-hidden>
                <IoCalendarOutline />
              </span>
              <div>
                <p className={styles.routineTitle}>Suggested routine</p>
                <p className={styles.routineText}>{formatSuggestedRoutine(draft)}</p>
              </div>
            </div>

            <Button type="button" block onClick={applyCustom}>
              Apply Goal
            </Button>
          </div>
        )}
      </div>

    </fieldset>
  );
}
