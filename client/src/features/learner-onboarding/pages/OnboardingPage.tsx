import { FormEvent, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import AuthLayout from '../../auth/components/AuthLayout';
import { landingFor, useSession } from '../../../core/session';
import {
  LEARNING_FOCUS_OPTIONS,
  type LearningFocusId,
  needsLearnerOnboarding,
  readLearnerCurriculum,
  resolveGradeIdFromKeyStages,
  saveLearnerCurriculum,
} from '../../../utils/learnerCurriculum';
import { getPublicKeyStages } from '../../../utils/api.js';
import { updateProfile } from '../../../utils/profile.js';
import { LearnerYearPickers } from '../../../ui/LearnerYearPickers/LearnerYearPickers';
import styles from '../components/onboarding.module.css';
import { postOnboardingPath } from '../postOnboardingPath';

export default function OnboardingPage() {
  const navigate = useNavigate();
  const { status, user } = useSession();
  const [params] = useSearchParams();
  const next = params.get('next') || '';
  const existing = readLearnerCurriculum();

  const [step, setStep] = useState(1);
  const [keyStage, setKeyStage] = useState(existing.keyStage || '');
  const [yearGroup, setYearGroup] = useState(existing.yearGroupName || '');
  const [focus, setFocus] = useState<LearningFocusId | ''>(existing.learningFocus || '');
  const [touched, setTouched] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (status === 'loading') return;
    if (status === 'anonymous') {
      navigate('/login?next=/onboarding', { replace: true });
      return;
    }
    if (user?.role && user.role !== 'student') {
      navigate(landingFor(user.role), { replace: true });
      return;
    }
    if (!needsLearnerOnboarding()) {
      // Already set up — land on the stored year, not a stale pre-save path (#796).
      navigate(postOnboardingPath(next), { replace: true });
    }
  }, [status, user, navigate, next]);

  const keyStageError = touched && step === 1 && !keyStage ? 'Choose your key stage.' : '';
  const yearError = touched && step === 1 && keyStage && !yearGroup ? 'Choose your year group.' : '';
  const focusError = touched && step === 2 && !focus ? 'Pick what you want to focus on.' : '';

  const goNext = () => {
    setTouched(true);
    if (!keyStage || !yearGroup) return;
    setStep(2);
  };

  const finish = async (event: FormEvent) => {
    event.preventDefault();
    setTouched(true);
    if (!keyStage || !yearGroup || !focus) return;
    setSaving(true);
    saveLearnerCurriculum({
      keyStage,
      yearGroupName: yearGroup,
      learningFocus: focus,
      markOnboardingComplete: true,
    });
    // Resolve Nursery / Year N to a CMS grade id so Skill Quest can select it (#798).
    try {
      const stages = await getPublicKeyStages();
      const gradeId = resolveGradeIdFromKeyStages(
        Array.isArray(stages) ? stages : [],
        yearGroup,
        keyStage,
      );
      if (gradeId) updateProfile({ yearGroup: gradeId });
    } catch {
      /* year label in the URL is still enough for Skill Quest to resolve */
    }
    // Compute the landing path after save so year/keyStage/grade reach Skill Quest (#796).
    navigate(postOnboardingPath(next), { replace: true });
  };

  const skipTo = postOnboardingPath(next);

  return (
    <AuthLayout
      title="Welcome — let’s set you up"
      subtitle="Tell us your year and what you want to learn so Skill Quest and your tools open on the right content."
      footer={
        <>
          Already set up? <Link to={skipTo}>Skip to your dashboard</Link>
        </>
      }
    >
      <div className={styles.wrap}>
        <p className={styles.steps} aria-live="polite">
          <span className={step === 1 ? styles.stepActive : undefined}>Step 1 — Your year</span>
          <span aria-hidden>·</span>
          <span className={step === 2 ? styles.stepActive : undefined}>Step 2 — Your goals</span>
        </p>

        {step === 1 ? (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              goNext();
            }}
          >
            <LearnerYearPickers
              keyStage={keyStage}
              yearGroup={yearGroup}
              onKeyStage={setKeyStage}
              onYearGroup={setYearGroup}
              keyStageError={keyStageError}
              yearError={yearError}
            />
            <div className={styles.actions}>
              <button type="submit" className={styles.primaryBtn}>
                Continue
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={finish}>
            <p className="text-sm text-slate-600 mb-3">What do you want to work on most? You can change this later in your profile.</p>
            <div className={styles.focusGrid} role="listbox" aria-label="Learning focus">
              {LEARNING_FOCUS_OPTIONS.map((option) => {
                const selected = focus === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    className={`${styles.focusCard} ${selected ? styles.focusCardSelected : ''}`}
                    onClick={() => setFocus(option.id)}
                  >
                    <p className={styles.focusTitle}>{option.title}</p>
                    <p className={styles.focusDesc}>{option.description}</p>
                  </button>
                );
              })}
            </div>
            {focusError ? <p className={styles.hint}>{focusError}</p> : null}
            <div className={styles.actions}>
              <button type="button" className={styles.secondaryBtn} onClick={() => setStep(1)}>
                Back
              </button>
              <button type="submit" className={styles.primaryBtn} disabled={saving}>
                {saving ? 'Saving…' : 'Start learning'}
              </button>
            </div>
          </form>
        )}
      </div>
    </AuthLayout>
  );
}
