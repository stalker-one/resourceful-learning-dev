import { resolveAssetUrl } from '../../../utils/api.js';
import { cx } from '../../../ui/cx';
import { isPlayfulTone, LETTERS, type QuizTone } from '../presentation';
import { GROUP_COLUMNS, VISUAL_OBJECTS, type VisualObject, type VisualPayload } from '../../../core/visuals';
import { ObjectGrid } from '../../../core/visuals/Glyphs';
import { QuestionVisualFigure } from './QuestionVisual';
import styles from '../Quiz.module.css';

const QUESTION_TONE: Record<QuizTone, string> = {
  y12: styles.question_y12,
  y34: styles.question_y34,
  y56: styles.question_y56,
  y79: styles.question_y79,
  gcse: styles.question_gcse,
};

/**
 * One question and its options.
 *
 * Nothing here knows which option is right — marking and the right/wrong review live on the
 * results screen after submit, not on the live card.
 */
export function QuestionCard({
  question,
  qi,
  choices,
  selected,
  tone,
  onChoose,
}: {
  question: {
    text: string;
    imageUrl?: string;
    visual?: VisualPayload | null;
    optionCounts?: number[];
    optionObject?: string;
  };
  qi: number;
  choices: string[];
  selected: number | null;
  tone: QuizTone;
  onChoose: (qi: number, ci: number) => void;
}) {
  const playful = isPlayfulTone(tone);
  const guided = tone === 'y56';
  const exam = tone === 'gcse';
  const cardGrid = playful || guided;

  // "Which picture shows exactly 6 circles?" — the picture belongs on each option. One above
  // four of them would be the answer in plain sight (#911).
  const optionCounts =
    Array.isArray(question.optionCounts) && question.optionCounts.length === choices.length
      ? question.optionCounts
      : null;
  const optionObject: VisualObject = VISUAL_OBJECTS.includes(question.optionObject as VisualObject)
    ? (question.optionObject as VisualObject)
    : 'circle';

  return (
    <div className={cx(styles.question, QUESTION_TONE[tone])}>
      <div className={styles.stem}>
        {!playful && (
          <span className={cx(styles.qMark, exam && styles.qMarkExam)}>
            {exam ? `${qi + 1}.` : `Q${qi + 1}`}
          </span>
        )}
        <p
          className={cx(
            styles.prompt,
            playful && styles.promptPlayful,
            guided && styles.promptGuided,
            (tone === 'y79' || exam) && styles.promptStandard,
            exam && styles.promptExam,
          )}
        >
          {question.text}
        </p>
      </div>
      {question.imageUrl && (
        <div className={cx(styles.diagram, playful && styles.diagramPlayful)}>
          <img
            src={resolveAssetUrl(question.imageUrl)}
            alt={`Diagram for question ${qi + 1}`}
          />
        </div>
      )}
      {/*
        The picture the question is about, if it came with one, and otherwise one worked out from
        the question's own numbers for the years it helps (#144, #911).

        Never alongside a real diagram: the question already has the picture it was written with,
        and a second one invented from the text would compete with it. The invented one is also
        never offered to the exam tones — a GCSE question that needs a figure ships one, and
        counters in front of somebody doing quadratics would be insulting rather than helpful.
        A picture the question was *written* with is drawn for every year group, because without
        it there is nothing to answer.
      */}
      {!question.imageUrl && !optionCounts && (
        <QuestionVisualFigure
          text={question.text}
          show={playful || guided}
          payload={question.visual}
        />
      )}
      <ul className={cx(styles.choices, cardGrid && styles.choicesGrid, playful && styles.choicesPlayful, exam && styles.choicesExam)}>
        {choices.map((choice, ci) => {
          const isSelected = selected === ci;
          return (
            <li key={ci}>
              <label
                className={cx(
                  styles.choice,
                  playful && styles.choicePlayful,
                  guided && styles.choiceGuided,
                  cardGrid && styles.choiceCard,
                  exam && styles.choiceExam,
                  isSelected && styles.choiceSelected,
                )}
              >
                <input
                  type="radio"
                  name={`q-${qi}`}
                  checked={isSelected}
                  onChange={() => onChoose(qi, ci)}
                  aria-label={`Select option ${LETTERS[ci] || ci + 1} for question ${qi + 1}`}
                />
                <span className={cx(styles.letter, playful && styles.letterPlayful, exam && styles.letterExam, isSelected && styles.letterOn)}>
                  {LETTERS[ci] || ci + 1}
                </span>
                {optionCounts ? (
                  <span className={styles.choicePicture}>
                    <ObjectGrid
                      object={optionObject}
                      count={optionCounts[ci]}
                      columns={GROUP_COLUMNS}
                      playful={playful}
                    />
                    {/* The label stays for a screen reader and for saying which one you picked. */}
                    <span className={styles.choiceCaption}>{choice}</span>
                  </span>
                ) : (
                  <span className={styles.choiceText}>{choice}</span>
                )}
              </label>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
