import { useEffect, useRef, useState } from 'react';
import {
  IoChevronForward,
  IoDocumentTextOutline,
  IoSparklesOutline,
} from 'react-icons/io5';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import type { CurriculumLabels, CurriculumValue } from '../../../core/curriculum';
import { Button, ButtonLink } from '../../../ui/Button/Button';
import { Card } from '../../../ui/Card/Card';
import {
  isOutputRejectedError,
  isQuotaError,
  isUnavailableError,
  isValidationError,
  useQuota,
  useWorksheetGeneration,
} from '../api';
import { SelectionCard, TopicStep } from '../components/TopicStep';
import { GenerationProgress } from '../components/GenerationProgress';
import { OptionsStep } from '../components/OptionsStep';
import { ReassuranceCard } from '../components/ReassuranceCard';
import { ToolBanner } from '../../../ui/ToolBanner';
import styles from '../components/Wizard.module.css';
import { canContinueFromContent, canContinueFromOptions } from '../estimate';
import { useWorksheetDraft } from '../hooks/useWorksheetDraft';
import type { WorksheetDraft } from '../types';

/**
 * A topic handed over by another tool — Test Me's "practise this" link carries the whole
 * curriculum position, so the wizard opens on the right topic instead of an empty picker.
 */
function curriculumFromQuery(params: URLSearchParams): { curriculum: CurriculumValue; labels: CurriculumLabels } | null {
  const topicId = Number(params.get('topicId'));
  const subjectId = Number(params.get('subjectId'));
  const keyStage = params.get('keyStage') ?? '';
  const yearGroup = params.get('yearGroup') ?? '';
  if (!topicId || !subjectId || !keyStage || !yearGroup) return null;
  const unitId = Number(params.get('unitId'));
  return {
    curriculum: { keyStage, yearGroup, subjectId, unitId: unitId || undefined, topicId },
    labels: { keyStage, yearGroup, topic: params.get('topic') ?? '' },
  };
}

/**
 * The options a row in My Worksheets hands back when it is duplicated, edited or retried (#191).
 * Only values the draft already allows are taken; anything else keeps the default.
 */
function optionsFromQuery(params: URLSearchParams): Partial<WorksheetDraft> {
  const patch: Partial<WorksheetDraft> = {};
  const purpose = params.get('purpose');
  if (purpose && ['practice', 'homework', 'revision', 'assessment'].includes(purpose)) {
    patch.purpose = purpose as WorksheetDraft['purpose'];
  }
  const minutes = Number(params.get('minutes'));
  if (minutes === 10 || minutes === 20 || minutes === 30) patch.lengthMinutes = minutes;
  const difficulty = params.get('difficulty');
  if (difficulty && ['foundation', 'mixed', 'higher'].includes(difficulty)) {
    patch.difficulty = difficulty as WorksheetDraft['difficulty'];
  }
  const style = params.get('style');
  if (style === 'printer_friendly' || style === 'colourful') patch.style = style;
  return patch;
}

/*
 * One page, one heading (#1114).
 *
 * It was three steps — what it is about, how it should look, a review — with a stepper, a Back
 * and a Next between each. Every answer on the form fits on one screen beside the rail, so the
 * steps were three clicks and two page-loads of ceremony around four questions.
 */
const PAGE_HEADING = {
  title: 'What is it about?',
  subtitle: 'Pick the key stage, the subject, then the unit or topic — and how it should look.',
};
type ErrorState = { title: string; message: string; action?: 'retry' | 'adjust' | 'upgrade' };

/**
 * Turns whatever failed — a rejected request, or a `failed` event from the job — into something
 * a teacher can act on. The engine's own code and message are shown when we have them, because
 * "Could not generate the worksheet" tells nobody what to change.
 */
function describeError(error: unknown): ErrorState {
  const coded = error as { code?: string; message?: string } | null;
  const code = coded?.code;
  const message = typeof coded?.message === 'string' ? coded.message : '';

  if (code === 'PLAN_REQUIRED') {
    return {
      title: 'Subscription required',
      message: message || 'Please subscribe to a package to generate the worksheet.',
      action: 'upgrade',
    };
  }
  if (isQuotaError(error) || code === 'WORKSHEET_QUOTA_EXCEEDED') {
    return {
      title: "That's this month's worksheets",
      message: message || 'You have used your monthly allowance.',
      action: 'upgrade',
    };
  }
  if (code === 'WORKSHEET_INVALID_CURRICULUM') {
    return {
      title: 'That topic is not in the curriculum yet',
      message: `${message || 'The chosen position is missing from the Resource Hub.'} Pick another topic, or tell us if it should be there.`,
      action: 'adjust',
    };
  }
  if (isOutputRejectedError(error) || code === 'TOOL_OUTPUT_REJECTED') {
    return {
      title: 'The questions did not pass our checks',
      message: `${message || 'The generator could not produce answers we trust.'} Try a different length or difficulty.`,
      action: 'adjust',
    };
  }
  if (code === 'LLM_NOT_CONFIGURED') {
    return {
      title: 'The generator is not switched on',
      message: 'No language model is configured for this environment yet.',
    };
  }
  if (isUnavailableError(error) || code === 'ENGINE_UNAVAILABLE' || code === 'ENGINE_TIMEOUT') {
    return {
      title: 'The generator is busy',
      message: message || 'The worksheet service did not answer in time. Please try again in a moment.',
      action: 'retry',
    };
  }
  if (isValidationError(error) || code === 'VALIDATION_ERROR') {
    return {
      title: 'Check your choices',
      message: message || 'Some of the options are not valid.',
      action: 'adjust',
    };
  }
  return {
    title: 'Could not generate the worksheet',
    message: [message, code ? `(${code})` : ''].filter(Boolean).join(' ') || 'Something went wrong on our side.',
    action: 'retry',
  };
}

export default function CreateWorksheetPage() {
  const { draft, setDraft } = useWorksheetDraft();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [errorState, setErrorState] = useState<ErrorState | null>(null);
  /*
   * A step refused for something the learner has not filled in is not the same thing as the
   * engine falling over, and the two were sharing one card at the foot of the page (#981). This
   * one goes to the step, on the block or the choice that is actually empty; `errorState` keeps
   * the card and is now only ever about the server.
   */
  /*
   * The refusal, and which half of the page it belongs to (#1114).
   *
   * Both halves used to be separate steps, so one error string could only ever be showing on
   * one of them. On a single page, handing the same string to both renders the message twice —
   * once under the curriculum and once under the options — and a teacher reads it as two
   * separate problems.
   */
  const [fieldError, setFieldError] = useState('');
  const [errorWhere, setErrorWhere] = useState<'content' | 'options'>('content');
  const stepHeading = useRef<HTMLHeadingElement>(null);
  const seeded = useRef(false);

  const { data: quota, isLoading: quotaLoading } = useQuota();

  const generation = useWorksheetGeneration({
    onReady: (worksheetId) => navigate(`/worksheets/${worksheetId}`),
    onFailed: (error) => setErrorState(describeError(error)),
  });

  /*
   * There is no step to sync (#1114). `?step=` still appears on "Use again" links saved before
   * this, and on one page it simply has nothing to select — the form opens prefilled either way,
   * which is what those links were for.
   */

  useEffect(() => {
    if (seeded.current) return;
    seeded.current = true;
    const handover = curriculumFromQuery(params);
    const options = optionsFromQuery(params);
    if (handover || Object.keys(options).length > 0) {
      setDraft((current) => ({
        ...current,
        ...(handover ?? {}),
        ...options,
      }));
    }
  }, [params, setDraft]);

  /** Any answer clears the refusal: the learner is already doing the thing we asked for. */
  const update = (next: WorksheetDraft) => {
    setFieldError('');
    setDraft(next);
  };

  /**
   * Take them to the step, rather than telling them at the bottom of a page they are not looking
   * at. The heading is the anchor: the message sits under it, and a screen reader lands on the
   * name of the thing being refused before hearing why.
   */
  const refuse = (message: string, where: 'content' | 'options') => {
    setFieldError(message);
    setErrorWhere(where);
    stepHeading.current?.focus();
  };

  const generate = () => {
    setErrorState(null);
    /*
     * Both checks here, because there is no step between them any more (#1114). The curriculum
     * first: it is the top of the page, and refusing the thing furthest from the button when
     * something above it is also unanswered would send a teacher hunting.
     */
    if (!canContinueFromContent(draft)) {
      refuse('Choose a unit to carry on.', 'content');
      return;
    }
    if (!canContinueFromOptions(draft)) {
      refuse('This one still needs an answer.', 'options');
      return;
    }
    if (quota?.plan === 'free') {
      setErrorState(
        describeError({
          code: 'PLAN_REQUIRED',
          message: 'Please subscribe to a package to generate the worksheet.',
        }),
      );
      return;
    }
    if (quota && quota.remaining !== null && quota.remaining <= 0) {
      setErrorState(describeError({ code: 'WORKSHEET_QUOTA_EXCEEDED', message: 'You have used your monthly allowance.' }));
      return;
    }
    void generation.start(draft);
  };

  const retry = () => {
    setErrorState(null);
    // "Adjust options" has nowhere to go now that the options are on this page already.
    if (errorState?.action !== 'adjust') void generation.start(draft);
  };

  const isGenerating = generation.isGenerating;

  return (
    <div className={styles.page}>
      {/* Same pictured banner as the list: clear left panel for type (#479). */}
      <ToolBanner
        className={styles.toolBanner}
        backTo="/tools"
        title="Worksheet"
        accent="Builder"
        subtitle="Curriculum-aligned practice in three steps."
        image="/images/tools/new-worksheet-builder-banner.png"
        clearCopy
                middleCard
        action={(
          <div className={styles.headerAside}>
            <Link to="/worksheets" className={styles.myWorksheets}>
              <IoDocumentTextOutline aria-hidden />
              My Worksheets
              <IoChevronForward aria-hidden />
            </Link>
            {quota && !quotaLoading && quota.plan === 'free' && (
              <p className={styles.quotaInfo}>Subscribe to generate worksheets</p>
            )}
            {quota && !quotaLoading && quota.plan !== 'free' && quota.remaining !== null && (
              <p className={styles.quotaInfo}>
                {quota.remaining > 0
                  ? `${quota.remaining} worksheet${quota.remaining === 1 ? '' : 's'} left this month`
                  : 'No worksheets left this month'}
              </p>
            )}
          </div>
        )}
      />

      <div className={styles.layout}>
        <div className={styles.main}>
          {!isGenerating && (
            <Card className={styles.stepCard}>
              <div className={styles.stepHead}>
                <h2 className={styles.stepTitle} ref={stepHeading} tabIndex={-1}>
                  {PAGE_HEADING.title}
                </h2>
                <p className={styles.hint}>{PAGE_HEADING.subtitle}</p>
              </div>
              <TopicStep
                draft={draft}
                onChange={update}
                error={errorWhere === 'content' ? fieldError : undefined}
              />
              <OptionsStep
                draft={draft}
                onChange={update}
                error={errorWhere === 'options' ? fieldError : undefined}
              />
            </Card>
          )}

          {isGenerating && (
            <GenerationProgress
              stage={generation.stage}
              percent={generation.percent}
              draft={draft}
              onCancel={generation.cancel}
            />
          )}

          {errorState && (
            <Card className={styles.errorBox} role="alert">
              <h2 className={styles.errorTitle}>{errorState.title}</h2>
              <p className={styles.errorMessage}>{errorState.message}</p>
              <div className={styles.nav}>
                {errorState.action === 'upgrade' && <ButtonLink to="/pricing">See plans</ButtonLink>}
                {errorState.action === 'adjust' && <Button variant="secondary" onClick={retry}>Adjust options</Button>}
                {errorState.action === 'retry' && <Button variant="secondary" onClick={retry}>Try again</Button>}
              </div>
            </Card>
          )}

          {!isGenerating && (
            <div className={styles.nav}>
              <Button className={styles.cta} leadingIcon={<IoSparklesOutline />} onClick={generate} loading={quotaLoading}>
                Generate worksheet
              </Button>
            </div>
          )}

        </div>

        <div className={styles.rail}>
          {!isGenerating && <SelectionCard draft={draft} />}
          <ReassuranceCard />
        </div>
      </div>
    </div>
  );
}
