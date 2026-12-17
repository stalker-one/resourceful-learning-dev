/** @vitest-environment jsdom */
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../../../mock/apiPath';
import { server } from '../../../test/msw/server';
import { lastCalculation, resetTargetGradeMocks } from '../mock/handlers';
import TargetGradePage from '../pages/TargetGradePage';

const session = vi.hoisted(() => ({ value: { status: 'authenticated', user: { id: 'u1', role: 'student' } } as Record<string, unknown> }));
vi.mock('../../../core/session', async (original) => ({
  ...(await original<typeof import('../../../core/session')>()),
  useSession: () => session.value,
}));

beforeEach(() => {
  resetTargetGradeMocks();
  session.value = { status: 'authenticated', user: { id: 'u1', role: 'student' } };
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

type User = ReturnType<typeof userEvent.setup>;

function renderPage() {
  const user = userEvent.setup();
  render(
    <MemoryRouter>
      <TargetGradePage />
    </MemoryRouter>,
  );
  return user;
}

const card = () => screen.getByRole('region', { name: 'Your Grade Target' });

/** Step 1 with a popular subject: GCSE Mathematics, AQA, Higher. */
async function openMaths(user: User, tier: 'Higher' | 'Foundation' = 'Higher') {
  await user.click(await screen.findByRole('button', { name: 'Mathematics' }));
  const tiers = await screen.findByRole('radiogroup', { name: 'Choose your tier' });
  await user.click(within(tiers).getByRole('radio', { name: new RegExp(tier) }));
  await user.click(screen.getByRole('button', { name: /Continue to calculator/ }));
  await screen.findByRole('heading', { name: `GCSE Mathematics · AQA ${tier}` });
}

describe('Grade Target', () => {
  it('chooses a course in step 1: qualification, board, subject and tier', async () => {
    const user = renderPage();
    const quals = await screen.findByRole('group', { name: 'Select your qualification' });
    expect(within(quals).getByRole('button', { name: /^GCSE/ })).toHaveAttribute('aria-pressed', 'true');
    expect(within(quals).getByRole('button', { name: /IGCSE.*Coming soon/ })).toBeDisabled();
    const boards = screen.getByRole('group', { name: 'Choose your exam board' });
    expect(within(boards).getByRole('button', { name: 'AQA' })).toHaveAttribute('aria-pressed', 'true');
    expect(within(boards).getByRole('button', { name: 'Eduqas' })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Continue to calculator/ })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Mathematics' }));
    const tiers = await screen.findByRole('radiogroup', { name: 'Choose your tier' });
    expect(within(tiers).getByRole('radio', { name: /Higher/ })).toHaveAttribute('aria-checked', 'true');
    expect(within(tiers).getByRole('radio', { name: /Foundation/ })).toHaveTextContent('Grades 1 – 5');
    expect(screen.getByText('GCSE Mathematics · AQA · Higher')).toBeInTheDocument();
    expect(screen.getByText(/Specification: 8300H/)).toBeInTheDocument();
  });

  it('shows the total and the marks to aim for on each paper before any exam', async () => {
    const user = renderPage();
    await openMaths(user);
    await user.click(screen.getByRole('button', { name: /Preparing for exams/ }));
    await waitFor(() => expect(within(card()).getByText('Marks needed in total')).toBeInTheDocument());
    expect(within(card()).getByText('Marks needed in total').previousElementSibling).toHaveTextContent('166/240');
    const aims = within(card()).getByRole('list', { name: 'Marks to aim for on each paper' });
    expect(within(aims).getAllByRole('listitem').map((li) => li.querySelector('b')?.textContent)).toEqual(['56', '56', '54']);

    await user.selectOptions(screen.getByLabelText('Target grade'), '9');
    await waitFor(() => expect(within(card()).getByText('Marks needed in total').previousElementSibling).toHaveTextContent('219/240'));
  });

  it('counts a mark only once the paper is sat, never an upcoming paper as zero', async () => {
    const user = renderPage();
    await openMaths(user);
    const mark = screen.getByLabelText(/Your mark on Paper 1 Higher/);
    expect(mark).toBeDisabled();

    await user.selectOptions(screen.getByLabelText('Have you sat Paper 1 Higher?'), 'sat');
    await user.type(mark, '70');
    await waitFor(() => expect(lastCalculation()?.marks).toEqual({ '8300/1H': 70 }));
    expect(await within(card()).findByText('Marks needed across your 2 papers left')).toBeInTheDocument();
    expect(within(card()).getByText('Marks needed across your 2 papers left').previousElementSibling).toHaveTextContent('96/160');
    expect(within(card()).getByText('Marks needed').nextElementSibling).toHaveTextContent('96');

    await user.clear(mark);
    await user.type(mark, '95');
    expect(screen.getByText('Enter 0 to 80')).toBeInTheDocument();
  });

  it('gives the grade once every mark is in', async () => {
    const user = renderPage();
    await openMaths(user);
    await user.click(screen.getByRole('button', { name: /Finished exams/ }));
    expect(screen.getByRole('button', { name: /Estimate my grade/ })).toBeInTheDocument();
    for (const name of ['Paper 1 Higher', 'Paper 2 Higher', 'Paper 3 Higher']) await user.type(screen.getByLabelText(new RegExp(`Your mark on ${name}`)), '60');
    expect(await screen.findByText('You reach your target of grade 7.')).toBeInTheDocument();
    expect(within(card()).getByText('Your total')).toBeInTheDocument();
  });

  it('tries other marks on the papers left with the what-if sliders', async () => {
    const user = renderPage();
    await openMaths(user);
    const whatIf = await screen.findByRole('region', { name: 'What if?' });
    await waitFor(() => expect(within(whatIf).getByText('Grade 7')).toBeInTheDocument());

    fireEvent.change(within(whatIf).getByLabelText('Paper 3 Higher'), { target: { value: '80' } });
    await waitFor(() => expect(lastCalculation()?.marks).toEqual({ '8300/1H': 56, '8300/2H': 56, '8300/3H': 80 }));
    expect(await within(whatIf).findByText('Grade 8')).toBeInTheDocument();
  });

  it('asks for the entry option and the papers when a course offers a choice', async () => {
    const user = renderPage();
    await user.type(await screen.findByLabelText('Course code or name'), 'religious');
    await user.click(await screen.findByRole('button', { name: /8062/ }));
    await waitFor(() => expect(screen.getByRole('button', { name: /Continue to calculator/ })).toBeEnabled());
    await user.click(screen.getByRole('button', { name: /Continue to calculator/ }));
    await user.selectOptions(await screen.findByLabelText(/Entry option/), 'AB');
    await waitFor(() => expect(lastCalculation()?.option).toBe('AB'));

    const pick = screen.getByRole('group', { name: 'Choose 2 of these' });
    expect(within(pick).getByRole('checkbox', { name: /Christianity/ })).toBeChecked();
    await user.click(within(pick).getByRole('checkbox', { name: /Islam/ }));
    expect(screen.getByText('Choose the rest of your papers to see the marks you need.')).toBeInTheDocument();
    await user.click(within(pick).getByRole('checkbox', { name: /Judaism/ }));
    await waitFor(() => expect(lastCalculation()?.papers).toEqual(['8062/1', '8062/2A', '8062/2C']));
  });

  it('goes back to step 1 to change the course', async () => {
    const user = renderPage();
    await openMaths(user, 'Foundation');
    await waitFor(() => expect(lastCalculation()?.tier).toBe('F'));
    expect(Array.from((screen.getByLabelText('Target grade') as HTMLSelectElement).options).map((o) => o.value)).toEqual(['5', '4', '3', '2', '1']);
    await user.click(screen.getByRole('button', { name: 'Change course' }));
    expect(await screen.findByRole('heading', { name: 'Select your qualification' })).toBeInTheDocument();
  });

  it('asks a visitor to log in, and never shows a plan wall', async () => {
    session.value = { status: 'unauthenticated', user: null };
    renderPage();
    expect(screen.getByText('Log in to use the calculator')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'How it works' })).toBeInTheDocument();
    cleanup();

    session.value = { status: 'authenticated', user: { id: 'u2', role: 'parent' } };
    server.use(http.get(api('/api/target-grade/options'), () => HttpResponse.json({ code: 'PLAN_REQUIRED', message: 'Upgrade' }, { status: 402 })));
    renderPage();
    expect(await screen.findByText('We could not load the grade boundaries')).toBeInTheDocument();
    expect(screen.queryByText(/paid plan/i)).not.toBeInTheDocument();
  });
});
