import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { MemoryRouter } from 'react-router-dom';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { ActIntro } from '../components/actByAct/ActIntro';
import { SectionContentAdmin } from '../components/admin/SectionContentAdmin';
import { ThemeHeader } from '../components/themes/ThemeHeader';
import { TextWordsContext, unitOf, wordsFor } from '../content/wording';
import { mockAct } from '../mock/actFixtures';
import { mockOverviewSection } from '../mock/fixtures';
import { englishHubHandlers } from '../mock/handlers';
import type { Act, EnglishHubSection } from '../types';

const server = setupServer(...englishHubHandlers);
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const NOVEL = wordsFor({ kind: 'novel', author: 'Charles Dickens' });

describe('the words a page uses for its text (#964)', () => {
  it('keeps the play wording, and gives a novel its own', () => {
    const play = wordsFor({ kind: 'play', author: 'William Shakespeare' });
    expect([play.Unit, play.work, play.scene, play.authorName]).toEqual(['Act', 'play', 'scene', 'Shakespeare']);
    expect(wordsFor().authorName).toBe('Shakespeare');
    expect([NOVEL.Unit, NOVEL.work, NOVEL.scene, NOVEL.authorName]).toEqual(['Chapter', 'novel', 'chapter', 'Dickens']);
  });

  it('takes the division word from the imported label', () => {
    expect(unitOf('Stave 1', 'Chapter')).toBe('Stave');
    expect(unitOf('Act IV', 'Chapter')).toBe('Act');
    expect(unitOf('BOOK 2', 'Chapter')).toBe('Book');
    expect(unitOf('Prologue', 'Chapter')).toBe('Chapter');
  });

  it("names a novel's divisions as the document does", async () => {
    const stave: Act = { ...(mockAct('act-1') as Act), label: 'Stave 1' };
    render(
      <TextWordsContext.Provider value={NOVEL}>
        <ActIntro act={stave} total={5} onExplore={() => undefined} />
      </TextWordsContext.Provider>,
    );
    expect(screen.getByRole('button', { name: /Explore Detailed Stave Summary/ })).toBeVisible();
  });

  it('follows a theme through the novel', () => {
    render(
      <MemoryRouter>
        <TextWordsContext.Provider value={NOVEL}>
          <ThemeHeader
            articleTitle="A Christmas Carol"
            bannerUrl=""
            themes={[]}
            completedKeys={[]}
            theme={{ key: 'redemption', title: 'Redemption', icon: 'idea', tagline: '', imageUrl: '' }}
            tab="tracker"
            allThemesHref="/"
            hrefFor={() => '/'}
          />
        </TextWordsContext.Provider>
      </MemoryRouter>,
    );
    expect(screen.getByText('Follow redemption chapter by chapter through the novel.')).toBeVisible();
  });
});

describe('renaming a page in the sidebar', () => {
  it('saves the sidebar name for that page', async () => {
    const actByAct: EnglishHubSection = {
      ...mockOverviewSection,
      id: 'sec_carol_acts',
      articleId: 'art_carol',
      key: 'act-by-act',
      navGroup: 'the-text',
      navLabel: 'Act by act',
    };
    let saved: unknown = null;
    server.use(
      http.get('*/api/english-hub/admin/articles/art_carol/sections', () =>
        HttpResponse.json({ sections: [{ ...mockOverviewSection, articleId: 'art_carol' }, actByAct] }),
      ),
      http.patch('*/api/english-hub/admin/sections/sec_carol_acts', async ({ request }) => {
        saved = await request.json();
        return HttpResponse.json({ ...actByAct, ...(saved as object) });
      }),
    );
    const user = userEvent.setup();
    render(
      <SectionContentAdmin
        article={{ id: 'art_carol', title: 'A Christmas Carol', slug: 'a-christmas-carol' }}
        section="act-by-act"
        onUpload={() => undefined}
      />,
    );
    const name = await screen.findByLabelText('Sidebar name');
    expect(name).toHaveValue('Act by act');
    await user.clear(name);
    await user.type(name, 'Stave by stave');
    await user.click(screen.getByRole('button', { name: 'Save name' }));
    await waitFor(() => expect(saved).toEqual({ navLabel: 'Stave by stave' }));
    expect(await screen.findByText(/Name saved/)).toBeVisible();
  });
});
