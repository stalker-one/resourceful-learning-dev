import { useState } from 'react';
import { Button } from '../Button/Button';
import { Container, PageHeader } from '../layout';
import { CurriculumPicker } from './CurriculumPicker';
import { CurriculumSummary } from './CurriculumSummary';
import { createDemoLoader, demoWeakAreas } from './demoTree';
import { useCurriculumSelection } from './useCurriculumSelection';

const loader = createDemoLoader();

/** Admin-only harness (next to the UI gallery) so the shared picker can be clicked without a tool page. */
export default function CurriculumPickerPlayground() {
  const { draft, setDraft } = useCurriculumSelection({ persistKey: 'dev.curriculum-picker' });
  const [step, setStep] = useState<1 | 2>(1);

  return (
    <Container size="narrow" className="py-10">
      <PageHeader
        eyebrow="Shared UI"
        title="Curriculum"
        accent="picker"
        subtitle="Used by Worksheet Builder, Test Me and Revision Roulette. Selection is controlled in the parent so it survives wizard steps."
      />
      {step === 1 ? (
        <CurriculumPicker
          value={draft.value}
          labels={draft.labels}
          loader={loader}
          learnerDefaults={{ yearGroup: 'Year 10' }}
          weakAreas={demoWeakAreas}
          onChange={(value, labels) => setDraft({ value, labels })}
        />
      ) : (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-ink">Review</h2>
          <CurriculumSummary value={draft.value} labels={draft.labels} />
        </section>
      )}
      <div className="mt-6 flex gap-3">
        <Button variant="secondary" onClick={() => setStep(step === 1 ? 2 : 1)}>
          {step === 1 ? 'Next' : 'Back'}
        </Button>
      </div>
    </Container>
  );
}
