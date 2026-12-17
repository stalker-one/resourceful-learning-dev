import {
  IoBrushOutline,
  IoBulbOutline,
  IoCheckboxOutline,
  IoColorWandOutline,
  IoFlashOutline,
  IoHappyOutline,
  IoLayersOutline,
  IoLeafOutline,
  IoListOutline,
  IoRibbonOutline,
  IoSchoolOutline,
  IoShuffleOutline,
  IoStarOutline,
  IoTimeOutline,
  IoTrophyOutline,
} from 'react-icons/io5';
import type { ReactNode } from 'react';
import { Textarea } from '../../../ui/Input/Input';
import { SegmentedChoice, type ChoiceOption } from '../../../ui/SegmentedChoice/SegmentedChoice';
import { Toggle } from '../../../ui/Toggle/Toggle';
import { estimateQuestions, resolvedMinutes } from '../estimate';
import type {
  QuestionStyle,
  WorksheetDifficulty,
  WorksheetDraft,
} from '../types';
import { TileIcon, type Tone } from './TileIcon';
import styles from './Wizard.module.css';

/**
 * The four choices the design puts on step two. Each one is a label the learner understands on
 * top of a field the engine understands: "Standard" is 20 minutes, "Challenge" is the higher
 * difficulty, "Smart mix" is the recommended blend. The colour is part of the label — green
 * reads as gentle, amber as hard — so it is set here with the words rather than in the kit.
 */
const LENGTHS: ChoiceOption<string>[] = [
  { value: '10', label: 'Quick', description: '1 page, ~10 mins', tone: 'teal', icon: <TileIcon tone="teal"><IoFlashOutline /></TileIcon> },
  { value: '20', label: 'Standard', description: '1–2 pages, ~15–20 mins', tone: 'blue', icon: <TileIcon tone="blue"><IoTimeOutline /></TileIcon> },
  { value: '30', label: 'Extended', description: '2+ pages, ~30 mins', tone: 'violet', icon: <TileIcon tone="violet"><IoLayersOutline /></TileIcon> },
];

const DIFFICULTIES: ChoiceOption<WorksheetDifficulty>[] = [
  { value: 'foundation', label: 'Foundation', description: 'Build confidence', tone: 'green', icon: <TileIcon tone="green"><IoLeafOutline /></TileIcon> },
  { value: 'mixed', label: 'Standard', description: 'Typical level', tone: 'blue', icon: <TileIcon tone="blue"><IoStarOutline /></TileIcon> },
  { value: 'higher', label: 'Challenge', description: 'Stretch thinking', tone: 'amber', icon: <TileIcon tone="amber"><IoTrophyOutline /></TileIcon> },
];

const STYLES: ChoiceOption<QuestionStyle>[] = [
  { value: 'smart', label: 'Smart mix', description: 'A blend of question types (recommended)', tone: 'violet', icon: <TileIcon tone="violet"><IoShuffleOutline /></TileIcon> },
  { value: 'practice', label: 'Practice', description: 'Focused practice', tone: 'blue', icon: <TileIcon tone="blue"><IoListOutline /></TileIcon> },
  { value: 'exam', label: 'Exam-style', description: 'Similar to assessments', tone: 'rose', icon: <TileIcon tone="rose"><IoSchoolOutline /></TileIcon> },
];

/** A switch with the coloured mark the design gives it; the kit's Toggle has no room for one. */
function IncludeToggle({
  tone,
  icon,
  label,
  hint,
  checked,
  onChange,
}: {
  tone: Tone;
  icon: ReactNode;
  label: string;
  hint: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className={styles.includeRow}>
      <TileIcon tone={tone}>{icon}</TileIcon>
      <Toggle className={styles.includeToggle} label={label} hint={hint} checked={checked} onChange={onChange} />
    </div>
  );
}

/** Step 2 — "Worksheet options": how it should look and what to include. */
export function OptionsStep({
  draft,
  onChange,
  error,
}: {
  draft: WorksheetDraft;
  onChange: (draft: WorksheetDraft) => void;
  /** Why the step was refused. Shown on the choice that is still empty (#981). */
  error?: ReactNode;
}) {
  const minutes = resolvedMinutes(draft);
  const estimate = estimateQuestions(minutes, draft.difficulty);
  const include = draft.include;
  /** The first of the three that is still empty — where the refusal belongs. */
  const missing = minutes < 5 ? 'length' : !draft.difficulty ? 'difficulty' : 'style';

  /*
   * What the fold is hiding, said in the summary — "Extras" alone tells a teacher nothing about
   * whether the thing they turned on last time is still on.
   */
  const extrasOn = [
    include.workedExample && 'Worked example',
    draft.mixTypes && 'Mixed types',
    include.selfAssessment && 'Self assessment',
    draft.style === 'colourful' && 'Fun elements',
  ].filter(Boolean) as string[];
  const extrasSummary = extrasOn.length ? `${extrasOn.join(' · ')} on` : 'Nothing on';

  return (
    <div className={styles.stack}>
      {/*
        The three choices across, not down (#1114).

        They were three full-width groups stacked on a step of their own. On one page that is
        three screens of scrolling before the Generate button, so they go side by side in the
        width a single group used to take — the same three panels the curriculum picker above
        them uses, so the page reads as one shape rather than two.
      */}
      <div className={styles.optionRow}>
        <SegmentedChoice
          label="Length"
          required
          compact
          error={error && missing === 'length' ? error : undefined}
          columns={3}
          centered
          value={String(draft.lengthMinutes)}
          options={LENGTHS}
          onChange={(value) => onChange({ ...draft, lengthMinutes: Number(value) as 10 | 20 | 30 })}
        />

        <SegmentedChoice
          label="Difficulty"
          required
          compact
          error={error && missing === 'difficulty' ? error : undefined}
          columns={3}
          centered
          value={draft.difficulty}
          options={DIFFICULTIES}
          onChange={(value) => onChange({ ...draft, difficulty: value })}
        />

        <SegmentedChoice
          label="Question style"
          required
          compact
          error={error && missing === 'style' ? error : undefined}
          columns={3}
          centered
          value={draft.questionStyle}
          options={STYLES}
          onChange={(value) => onChange({ ...draft, questionStyle: value })}
        />
      </div>

      {/*
        Extras, folded away (#1114).

        Four toggles and a free-text box are the least-used part of the form and the longest, so
        on a single page they sit behind a summary that says what is on. `<details>` rather than
        state: it opens without JavaScript, and the browser gives the keyboard and screen-reader
        behaviour for free.
      */}
      <details className={styles.extras}>
        <summary className={styles.extrasSummary}>
          <span className={styles.extrasTitle}>Extras</span>
          <span className={styles.extrasState}>{extrasSummary}</span>
        </summary>

      <fieldset className={styles.includes}>
        <legend className={styles.legend}>Include additional elements</legend>
        <IncludeToggle
          tone="green"
          icon={<IoCheckboxOutline />}
          label="Worked example"
          hint="Show a clear example at the start."
          checked={include.workedExample}
          onChange={(checked) => onChange({ ...draft, include: { ...include, workedExample: checked } })}
        />
        <IncludeToggle
          tone="rose"
          icon={<IoColorWandOutline />}
          label="Mix question types"
          hint="E.g. pictures, word problems, fill in the blanks."
          checked={draft.mixTypes}
          onChange={(checked) => onChange({ ...draft, mixTypes: checked })}
        />
        <IncludeToggle
          tone="violet"
          icon={<IoBulbOutline />}
          label="Self assessment"
          hint={'Add a "how did you find this?" section.'}
          checked={include.selfAssessment ?? false}
          onChange={(checked) => onChange({ ...draft, include: { ...include, selfAssessment: checked } })}
        />
        <IncludeToggle
          tone="amber"
          icon={<IoHappyOutline />}
          label="Fun elements"
          hint="Use illustrations and colours (perfect for KS1)."
          checked={draft.style === 'colourful'}
          onChange={(checked) => onChange({ ...draft, style: checked ? 'colourful' : 'printer_friendly' })}
        />
      </fieldset>

      <div className={styles.notesBlock}>
        <span className={styles.notesIcon} aria-hidden><IoBrushOutline /></span>
        <Textarea
          label="Anything specific?"
          hint={`Optional — about ${estimate} questions in ${minutes} minutes.`}
          rows={3}
          maxLength={200}
          placeholder="e.g. focus on factorising, include a real-life context"
          value={draft.notes}
          onChange={(event) => onChange({ ...draft, notes: event.target.value })}
        />
      </div>

      </details>

      <p className={styles.estimateLine}>
        <IoRibbonOutline aria-hidden />
        {`About ${estimate} questions · ${minutes} minutes`}
      </p>
    </div>
  );
}
