import { IoArrowBackOutline, IoArrowForwardOutline, IoBulbOutline, IoTimeOutline } from 'react-icons/io5';
import { AppLoadingScreen } from '../../../components/AppLoadingScreen';
import ReportMistake from '../../../components/ReportMistake.jsx';
import SubscriptionGuard from '../../../components/SubscriptionGuard.jsx';
import { ProgressBar } from '../../../ui/ProgressBar/ProgressBar';
import { cx } from '../../../ui/cx';
import { learnerYearLabel } from '../../../utils/learnerCurriculum';
import { CelebrateOverlay } from '../components/CelebrateOverlay';
import { QuestionCard } from '../components/QuestionCard';
import { QuizIntro } from '../components/QuizIntro';
import { Results } from '../components/Results';
import { useQuiz } from '../hooks/useQuiz';
import {
  formatElapsed,
  isExamTone,
  quizTone,
  quizToneLabel,
  type QuizTone,
} from '../presentation';
import styles from '../Quiz.module.css';

const PAGE_TONE: Record<QuizTone, string> = {
  y12: styles.page_y12,
  y34: styles.page_y34,
  y56: styles.page_y56,
  y79: styles.page_y79,
  gcse: styles.page_gcse,
};

/**
 * The first quiz on a topic is written on demand, which takes a few seconds (#698). Saying so
 * turns a wait that looks broken into one a learner can account for.
 */
const WRITING_MESSAGES = [
  'Writing fresh questions on this topic...',
  'Picking the ones worth asking...',
  'Almost there — your quiz is nearly ready.',
] as const;

function hintFor(question: { hint?: string; tip?: string } | undefined): string {
  return String(question?.hint || question?.tip || '').trim();
}

function QuizContent() {
  const vm = useQuiz();
  const tone = quizTone({
    subject: vm.quiz?.subject,
    unit: vm.quiz?.unit,
    title: vm.quiz?.title,
    gradeName: vm.gradeName,
    keyStage: vm.keyStage,
    learnerYear: learnerYearLabel(),
  });
  const qi = vm.currentIndex;
  const question = vm.quiz?.questions?.[qi];
  const selected = vm.answers[qi];
  const isLast = qi >= vm.total - 1;
  const canAdvance = selected !== null && selected !== undefined;
  const exam = isExamTone(tone);
  const showIntro = Boolean(vm.quiz && !vm.result && !vm.attemptLive);

  return (
    <section
      className={cx(styles.page, PAGE_TONE[tone], vm.result && styles.pageResults)}
      data-quiz-tone={tone}
    >
      <CelebrateOverlay celebrate={vm.celebrate && !exam} confettiRef={vm.confettiRef} />

      {vm.loading && <AppLoadingScreen variant="section" messages={WRITING_MESSAGES} />}
      {vm.error && <p className={cx(styles.status, styles.statusError)}>{vm.error}</p>}

      {vm.quiz && vm.result && (
        <div className={styles.resultsStage}>
          <Results
            result={vm.result}
            remark={vm.remark}
            review={vm.review}
            quiz={vm.quiz}
            showAllReview={vm.showAllReview}
            elapsed={vm.elapsed}
            tone={tone}
            onToggleReview={() => vm.setShowAllReview((open) => !open)}
            onRetry={vm.retry}
            onBack={vm.goBack}
          />
        </div>
      )}

      {showIntro && (
        <QuizIntro
          tone={tone}
          questionCount={vm.total}
          title={vm.quiz?.title}
          onStart={vm.beginAttempt}
          onBack={vm.goBack}
        />
      )}

      {vm.quiz && !vm.result && vm.attemptLive && question && (
        <div className={cx(styles.stage, exam && styles.stageExam)}>
          <div className={cx(styles.main, exam && styles.mainExam)}>
            <p className={styles.kicker}>
              {quizToneLabel(tone)}
              <span className={styles.toneChip}>{vm.quiz.subject}</span>
            </p>
            <h1 className={cx(styles.title, exam && styles.titleExam)}>{vm.quiz.title}</h1>
            <p className={styles.lead}>
              {`Test your understanding with ${vm.total} quick question${vm.total === 1 ? '' : 's'}.`}
            </p>
            <div className={styles.quizMeter}>
              <span>Question {qi + 1} of {vm.total}</span>
              <ProgressBar
                value={vm.total ? ((qi + 1) / vm.total) * 100 : 0}
                size="sm"
                label="Question progress"
                labelHidden
                className={styles.quizMeterBar}
              />
            </div>
            <div className={styles.report}>
              <ReportMistake
                contentType="quiz"
                contentTitle={vm.quiz.title}
                quizId={vm.id}
                subject={vm.quiz.subject}
              />
            </div>

            <QuestionCard
              question={question}
              qi={qi}
              choices={vm.displayChoices[qi] || question.choices}
              selected={selected}
              tone={tone}
              onChoose={vm.choose}
            />

            <div className={styles.navRow}>
              <button type="button" onClick={vm.goPrev} disabled={qi === 0} className={styles.ghost}>
                <IoArrowBackOutline aria-hidden />
                Previous
              </button>
              {isLast ? (
                <button
                  type="button"
                  onClick={vm.submit}
                  disabled={!canAdvance || vm.submitting}
                  className={styles.primary}
                >
                  {vm.submitting ? 'Submitting…' : exam ? 'Submit paper' : 'Finish'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={vm.goNext}
                  disabled={!canAdvance}
                  className={styles.primary}
                >
                  Next question
                  <IoArrowForwardOutline aria-hidden />
                </button>
              )}
            </div>
          </div>

          <aside className={styles.rail}>
            <div className={styles.railCard}>
              <p className={styles.railLabel}>{exam ? 'Time' : 'Time elapsed'}</p>
              <div className={styles.timer}>
                <span className={styles.timerIcon} aria-hidden><IoTimeOutline /></span>
                <time dateTime={`PT${vm.elapsed}S`}>{formatElapsed(vm.elapsed)}</time>
              </div>
            </div>

            <div className={styles.railCard}>
              <p className={styles.railLabel}>{exam ? 'Questions' : 'Question navigator'}</p>
              <div className={styles.dots} role="navigation" aria-label="Question navigator">
                {vm.quiz.questions.map((_: unknown, index: number) => {
                  const answered = vm.answers[index] !== null;
                  const current = index === qi;
                  return (
                    <button
                      key={index}
                      type="button"
                      onClick={() => vm.goTo(index)}
                      className={cx(styles.dot, current && styles.dotNow, !current && answered && styles.dotDone)}
                      aria-label={`Question ${index + 1}${answered ? ', answered' : ''}`}
                      aria-current={current ? 'step' : undefined}
                    >
                      {index + 1}
                    </button>
                  );
                })}
              </div>
            </div>

            {hintFor(question) && !exam && (
              <div className={styles.tip}>
                <span className={styles.tipIcon} aria-hidden><IoBulbOutline /></span>
                <p>
                  <strong>Hint</strong>
                  {hintFor(question)}
                </p>
              </div>
            )}
          </aside>
        </div>
      )}
    </section>
  );
}

export default function QuizPage() {
  return (
    <SubscriptionGuard>
      <QuizContent />
    </SubscriptionGuard>
  );
}
