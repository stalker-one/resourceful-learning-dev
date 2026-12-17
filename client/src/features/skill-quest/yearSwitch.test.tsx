// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { useEffect, useState } from 'react';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation, useSearchParams } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ScrollToTop from '../../components/ScrollToTop.jsx';
import { SkillQuestContent } from './pages/SkillQuestPage';

/** A slow answer, so the URL, the props and the data land in different commits as on a slow device. */
const later = <T,>(value: T, ms = 8) => new Promise<T>((resolve) => setTimeout(() => resolve(value), ms));

vi.mock('../../components/SubscriptionGuard.jsx', () => ({
  default: ({ children }: { children: React.ReactNode }) => children,
}));

vi.mock('../../utils/api.js', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  authMe: async () => ({ loggedIn: true, user: { id: 'u1', role: 'student', name: 'Ada' } }),
  getPublicKeyStages: async () => [
    {
      id: 'ks3',
      name: 'KS 3',
      grades: [
        { id: 'g7', name: 'Year 7' },
        { id: 'g8', name: 'Year 8' },
        { id: 'g9', name: 'Year 9' },
      ],
    },
  ],
  getSkillQuestSummary: async () => ({ totalPoints: 0, potentialPoints: 0 }),
  getSkillQuestSubjects: (gradeId: string) =>
    later({
      subjects: [
        {
          id: `${gradeId}-maths`,
          key: 'maths',
          name: 'Maths',
          unitObjs: [{ id: `${gradeId}-unit`, name: `Unit of ${gradeId}` }],
        },
      ],
    }),
  getSkillsByUnit: ({ unitId }: { unitId: string }) =>
    later({
      skills: [
        { id: `${unitId}-topic`, name: `Topic of ${unitId}`, status: 'not_started' },
        { id: `${unitId}-second`, name: `Second topic of ${unitId}`, status: 'not_started' },
      ],
    }),
  getSkillQuestQuizForUnit: async () => null,
  getMyLastQuizAttempt: async () => null,
}));

/** Every URL the board went through. */
const urls: string[] = [];

function UrlLog() {
  const { search } = useLocation();
  useEffect(() => {
    urls.push(search);
  }, [search]);
  return null;
}

/** How the Resources page hosts the board: its own copy of the year, one commit behind the URL. */
function ResourcesHost() {
  const [params] = useSearchParams();
  const [gradeId, setGradeId] = useState('');
  const [keyStageId, setKeyStageId] = useState('');
  useEffect(() => {
    setGradeId(params.get('grade') || '');
    setKeyStageId(params.get('keyStage') || '');
  }, [params]);
  if (!keyStageId) return null;
  return <SkillQuestContent keyStageId={keyStageId} initialGradeId={gradeId} showHero={false} />;
}

const gradesIn = (list: string[]) => list.map((url) => new URLSearchParams(url).get('grade'));

describe.each([
  ['the Resources page', '/packs?keyStage=ks3&grade=g8'],
  ['the embedded Skill Quest view', '/packs?view=skillquest&keyStage=ks3&grade=g8'],
])('switching year on %s (#1086)', (_name, start) => {
  beforeEach(() => {
    localStorage.clear();
    urls.length = 0;
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('moves to the new year once, without blanking, bouncing back or moving the page', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <MemoryRouter initialEntries={[start]}>
        <ScrollToTop />
        <UrlLog />
        <ResourcesHost />
      </MemoryRouter>,
    );
    await screen.findAllByText('Topic of g8-unit');
    await waitFor(() => expect(urls.at(-1)).toContain('unit=g8-unit'));
    await new Promise((resolve) => setTimeout(resolve, 60));

    // What the board shows, every time the page changes from here on.
    const shown: string[] = [];
    const unitOnBoard = () => /Unit of (g\d)/.exec(container.textContent || '')?.[1] ?? 'blank';
    const watcher = new MutationObserver(() => shown.push(unitOnBoard()));
    watcher.observe(container, { childList: true, subtree: true, characterData: true });
    const urlsBefore = urls.length;
    vi.mocked(Element.prototype.scrollIntoView).mockClear();
    vi.mocked(window.scrollTo).mockClear();

    await user.click(screen.getByRole('button', { name: 'Year 8' }));
    const picker = (await screen.findByRole('button', { name: 'Year 9' })).parentElement?.parentElement;
    await user.click(within(picker as HTMLElement).getByRole('button', { name: 'Year 9' }));

    await screen.findAllByText('Topic of g9-unit');
    await waitFor(() => expect(urls.at(-1)).toContain('unit=g9-unit'));
    await new Promise((resolve) => setTimeout(resolve, 120));
    watcher.disconnect();

    // The picker's own label; its menu may still be animating closed.
    const yearCard = screen.getByText('Select Year').parentElement as HTMLElement;
    expect(within(yearCard).getAllByRole('button')[0]).toHaveTextContent('Year 9');
    expect(screen.queryAllByText('Topic of g8-unit')).toEqual([]);

    const after = urls.slice(urlsBefore);
    // Never back to the old year once the new one is in the URL.
    const firstNew = gradesIn(after).indexOf('g9');
    expect(firstNew).toBeGreaterThanOrEqual(0);
    expect(gradesIn(after.slice(firstNew))).not.toContain('g8');
    // A subject or unit of the old year never rides along with the new year.
    expect(after.filter((url) => url.includes('grade=g9') && /g8-(maths|unit)/.test(url))).toEqual([]);
    expect(after.length).toBeLessThanOrEqual(2);

    // The board goes old year → new year, and is never empty on the way.
    expect(shown).not.toContain('blank');
    expect(shown.slice(shown.indexOf('g9'))).not.toContain('g8');

    expect(Element.prototype.scrollIntoView).not.toHaveBeenCalled();
    expect(window.scrollTo).not.toHaveBeenCalled();
  }, 20_000);
});
