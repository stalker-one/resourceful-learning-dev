/** @vitest-environment jsdom */
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { CurriculumLabels, CurriculumValue } from '../../core/curriculum';
import { CurriculumPicker } from './CurriculumPicker';
import { CurriculumSummary } from './CurriculumSummary';
import { createDemoLoader, demoWeakAreas } from './demoTree';
import { useCurriculumSelection } from './useCurriculumSelection';

const loader = createDemoLoader();

function PickerHarness({
  weakAreas,
  learnerDefaults,
}: {
  weakAreas?: typeof demoWeakAreas;
  learnerDefaults?: { yearGroup?: string; subjectId?: number };
}) {
  const [value, setValue] = useState<CurriculumValue>({});
  const [labels, setLabels] = useState<CurriculumLabels>({});
  return (
    <CurriculumPicker
      value={value}
      labels={labels}
      loader={loader}
      weakAreas={weakAreas}
      learnerDefaults={learnerDefaults}
      onChange={(next, nextLabels) => {
        setValue(next);
        setLabels(nextLabels);
      }}
    />
  );
}

function WizardHarness() {
  const { draft, setDraft } = useCurriculumSelection();
  const [step, setStep] = useState<1 | 2>(1);
  return (
    <div>
      {step === 1 ? (
        <CurriculumPicker
          value={draft.value}
          labels={draft.labels}
          loader={loader}
          onChange={(value, labels) => setDraft({ value, labels })}
        />
      ) : (
        <CurriculumSummary value={draft.value} labels={draft.labels} />
      )}
      <button type="button" onClick={() => setStep((current) => (current === 1 ? 2 : 1))}>
        {step === 1 ? 'Next' : 'Back'}
      </button>
    </div>
  );
}

/**
 * Pick one option from a step, whichever shape that step takes.
 *
 * Three shapes now. Key stage and year are dropdowns — one-word decisions, side by side (#320).
 * Subject, unit and topic are cards, the same ones the Worksheet Builder uses (#327). The exam
 * board is still a tile group. The callers below care about the choice, not the control.
 */
async function choose(group: string, name: string) {
  // A tile group is a fieldset with a legend, which `getByLabelText` also matches — so take the
  // dropdown path only for something that really is a `<select>`.
  const labelled = screen.queryByLabelText(group);
  const dropdown = labelled instanceof HTMLSelectElement ? labelled : null;
  if (dropdown) {
    // The options arrive from the mirror, so wait for the one being chosen rather than reading
    // an empty select the moment it renders.
    const option = await within(dropdown).findByRole('option', { name });
    await userEvent.selectOptions(dropdown, option.getAttribute('value')!);
    return;
  }
  const tiles = screen.queryByRole('radiogroup', { name: group });
  if (tiles) {
    await userEvent.click(within(tiles).getByRole('radio', { name }));
    return;
  }
  await userEvent.click(await findCardIn(group, name));
}

/**
 * The card for a subject, unit or topic, inside the group that holds it.
 *
 * Scoped to the group because a topic card carries its unit under its name, and because the
 * "recently used" row repeats a subject and a topic in one label — an unscoped search by name
 * would match two things.
 */
function cardIn(group: string, name: string) {
  return within(screen.getByRole('group', { name: group }))
    .getByRole('button', { name: new RegExp(`^${name}`) });
}

function findCardIn(group: string, name: string) {
  return screen
    .findByRole('group', { name: group })
    .then((field) => within(field).getByRole('button', { name: new RegExp(`^${name}`) }));
}

function queryCardIn(group: string, name: string) {
  const field = screen.queryByRole('group', { name: group });
  return field ? within(field).queryByRole('button', { name: new RegExp(`^${name}`) }) : null;
}

describe('CurriculumPicker', () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it('resets year, subject, unit and topic when the key stage changes', async () => {
    render(<PickerHarness />);
    await choose('Key stage', 'Key Stage 4');
    await choose('Year', 'Year 10');
    await choose('Subject', 'Mathematics');
    await choose('Unit', 'Algebra');
    await choose('Topic', 'Quadratic equations');
    expect(cardIn('Topic', 'Quadratic equations')).toHaveAttribute('aria-pressed', 'true');

    await choose('Key stage', 'Key Stage 3');
    const year = screen.getByLabelText('Year');
    expect(await within(year).findByRole('option', { name: 'Year 7' })).toBeInTheDocument();
    expect(within(year).queryByRole('option', { name: 'Year 10' })).not.toBeInTheDocument();
    // Everything under the year goes with it.
    expect(queryCardIn('Subject', 'Mathematics')).not.toBeInTheDocument();
    expect(queryCardIn('Topic', 'Quadratic equations')).not.toBeInTheDocument();
  });

  it('moves between tiles with arrow keys', async () => {
    // Key stage and year are dropdowns (#320), and subject, unit and topic are cards (#327);
    // both get the browser's own keyboard handling. The tile group that remains — the exam
    // board — still moves with the arrows, like a radio group.
    const user = userEvent.setup();
    render(<PickerHarness />);
    await choose('Key stage', 'Key Stage 4');
    const boards = await screen.findByRole('radiogroup', { name: 'Exam board' });
    const options = within(boards).getAllByRole('radio');
    options[0]!.focus();
    await user.keyboard('{ArrowRight}');
    expect(options[1]!).toHaveAttribute('aria-checked', 'true');
    expect(options[1]!).toHaveFocus();
  });

  it('disables weak areas with a hint when the profile has none', async () => {
    render(<PickerHarness />);
    await within(screen.getByLabelText('Key stage')).findByRole('option', { name: 'Key Stage 3' });
    expect(screen.getByRole('switch', { name: 'Use my weak areas' })).toBeDisabled();
    expect(screen.getByText(/No weak areas yet/)).toBeInTheDocument();
  });

  it('fills the selection from a weak area shortcut', async () => {
    render(<PickerHarness weakAreas={demoWeakAreas} />);
    await userEvent.click(await screen.findByRole('switch', { name: 'Use my weak areas' }));
    expect(await findCardIn('Topic', 'Quadratic equations')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('switch', { name: 'Use my weak areas' })).toHaveAttribute('aria-checked', 'true');
  });

  it('keeps the selection when a wizard moves between steps', async () => {
    render(<WizardHarness />);
    await choose('Key stage', 'Key Stage 4');
    await choose('Year', 'Year 10');
    await choose('Subject', 'Mathematics');
    await choose('Unit', 'Algebra');
    await choose('Topic', 'Quadratic equations');
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(within(screen.getByLabelText('Selected curriculum')).getAllByText('Quadratic equations').length).toBeGreaterThan(0);
    await userEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(await findCardIn('Topic', 'Quadratic equations')).toHaveAttribute('aria-pressed', 'true');
  });

  it('filters tiles by search and shows an exam board on KS4', async () => {
    render(<PickerHarness />);
    await choose('Key stage', 'Key Stage 4');
    expect(await screen.findByRole('radiogroup', { name: 'Exam board' })).toBeInTheDocument();
    await choose('Year', 'Year 10');
    await userEvent.type(screen.getByPlaceholderText('Search subjects, units or topics'), 'bio');
    expect(cardIn('Subject', 'Biology')).toBeInTheDocument();
    expect(queryCardIn('Subject', 'Mathematics')).not.toBeInTheDocument();
  });

  it('applies year and subject defaults from the learner profile', async () => {
    render(<PickerHarness learnerDefaults={{ yearGroup: 'Year 8', subjectId: 5 }} />);
    const year = await screen.findByLabelText('Year');
    await within(year).findByRole('option', { name: 'Year 8' });
    expect(year).toHaveValue('Year 8');
    expect(cardIn('Subject', 'Biology')).toHaveAttribute('aria-pressed', 'true');
  });

  it('uses the same picker for every Sprint 1 tool without feature props', async () => {
    function ToolPage() {
      const [value, setValue] = useState<CurriculumValue>({});
      const [labels, setLabels] = useState<CurriculumLabels>({});
      return (
        <CurriculumPicker
          value={value}
          labels={labels}
          loader={loader}
          onChange={(next, nextLabels) => {
            setValue(next);
            setLabels(nextLabels);
          }}
        />
      );
    }
    const { unmount } = render(<ToolPage />);
    await within(screen.getByLabelText('Key stage')).findByRole('option', { name: 'Key Stage 3' });
    unmount();
    render(<ToolPage />);
    expect(await screen.findByLabelText('Curriculum picker')).toBeInTheDocument();
  });
});

describe('what the page still needs (#981)', () => {
  it('shows the refusal against the level that is unanswered, and moves it down as they answer', async () => {
    function Harness({ error }: { error: string }) {
      const [value, setValue] = useState<CurriculumValue>({});
      const [labels, setLabels] = useState<CurriculumLabels>({});
      return (
        <CurriculumPicker
          value={value}
          labels={labels}
          loader={loader}
          error={error}
          onChange={(next, nextLabels) => {
            setValue(next);
            setLabels(nextLabels);
          }}
        />
      );
    }

    render(<Harness error="Choose a topic to carry on." />);
    const picker = await screen.findByLabelText('Curriculum picker');

    // On the picker, not in a card at the foot of the page.
    const refusal = screen.getByRole('alert');
    expect(refusal).toHaveTextContent('Choose a topic to carry on.');
    expect(picker).toContainElement(refusal);

    // It sits above the key stage while that is what is missing — the first thing to do.
    const keyStage = await screen.findByLabelText('Key stage');
    expect(refusal.compareDocumentPosition(keyStage)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);

    // Answer it, and the message follows them down to the next unanswered level rather than
    // staying put and pointing at something already done.
    await userEvent.selectOptions(
      keyStage,
      (await within(keyStage).findByRole('option', { name: 'Key Stage 3' })).getAttribute('value')!,
    );
    const year = await screen.findByLabelText('Year');
    expect(screen.getByRole('alert').compareDocumentPosition(year)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
  });

  it('says nothing when the page has not asked it to', async () => {
    render(<PickerHarness />);
    await screen.findByLabelText('Curriculum picker');
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
