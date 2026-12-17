import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { api } from '../../../mock/apiPath';
import { putInUploads, sanitizeImageFile } from '../api';
import { overviewBandOf } from '../overviewBands';
import { englishHubHandlers } from '../mock/handlers';
import { mockArticles, mockNav } from '../mock/fixtures';
import EnglishHubPage from '../pages/EnglishHubPage';
import ArticleSectionPage from '../pages/ArticleSectionPage';
import AdminEnglishHubPage from '../pages/AdminEnglishHubPage';

const server = setupServer(...englishHubHandlers);

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

describe('EnglishHubPage', () => {
  it('shows the hero and article shelves from the API', async () => {
    render(
      <MemoryRouter>
        <EnglishHubPage />
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { level: 1, name: /English Learning Hub/i })).toBeVisible();
    expect(document.querySelector('img[src="/images/english-gcse-banner.png"]')).not.toBeNull();

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Macbeth' })).toBeVisible();
    });
    expect(screen.getByRole('heading', { name: 'A Christmas Carol' })).toBeVisible();
  });

  it('filters shelves when a category pill is chosen', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <EnglishHubPage />
      </MemoryRouter>,
    );
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Macbeth' })).toBeVisible());

    await user.click(screen.getByRole('tab', { name: 'Modern Text' }));
    expect(screen.getByRole('heading', { name: 'An Inspector Calls' })).toBeVisible();
    expect(screen.queryByRole('heading', { name: 'Macbeth' })).toBeNull();
  });

  it('shows an empty state when the API returns no articles', async () => {
    server.use(
      http.get(api('/api/english-hub/articles'), () => HttpResponse.json({ articles: [] })),
    );
    render(
      <MemoryRouter>
        <EnglishHubPage />
      </MemoryRouter>,
    );
    await waitFor(() => {
      expect(screen.getByText(/Texts will appear here/i)).toBeVisible();
    });
    expect(mockArticles.length).toBeGreaterThan(0);
  });
});

describe('ArticleSectionPage', () => {
  it('renders sidebar, plot summary hero and timeline rows', async () => {
    render(
      <MemoryRouter initialEntries={['/english-hub/macbeth/overview']}>
        <Routes>
          <Route path="/english-hub/:slug/:sectionKey" element={<ArticleSectionPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Plot Summary' })).toBeVisible();
    });
    expect(screen.getByRole('heading', { name: 'What is Macbeth about?' })).toBeVisible();
    expect(screen.getByRole('link', { name: /Back to Macbeth/i })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Overview' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.getByRole('heading', { name: 'The Prophecy' })).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Murder and Guilt' })).toBeVisible();
    expect(screen.getByRole('heading', { name: /Top 5 quotes you must know for AO2/i })).toBeVisible();
    expect(screen.getByText('Ambition and downfall')).toBeVisible();
    expect(screen.getAllByText(/Fair is foul/i).length).toBeGreaterThan(0);
    expect(screen.getByRole('heading', { name: 'Main characters' })).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Lady Macbeth' })).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Key themes' })).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Ambition' })).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Historical context' })).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Macbeth: frequently asked questions' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'What is Macbeth about in one sentence?' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(screen.getByText(/A soldier believes a prophecy/)).toBeVisible();
  });

  it('marks unfinished sidebar pages as coming soon and does not open them', async () => {
    // Every seeded page is live now (#926), so a future page stands in for an unfinished one.
    const future = { key: 'video-guide', navGroup: 'exam' as const, navLabel: 'Video guide', icon: 'search', sortOrder: 90 };
    mockNav.push(future);
    try {
      const user = userEvent.setup();
      render(
        <MemoryRouter initialEntries={['/english-hub/macbeth/overview']}>
          <Routes>
            <Route path="/english-hub/:slug/:sectionKey" element={<ArticleSectionPage />} />
          </Routes>
        </MemoryRouter>,
      );

      await waitFor(() => {
        expect(screen.getByRole('heading', { level: 1, name: 'Plot Summary' })).toBeVisible();
      });
      const nav = screen.getByRole('navigation', { name: 'Macbeth sections' });
      expect(screen.getAllByText('Coming soon').length).toBeGreaterThan(0);
      expect(within(nav).queryByRole('link', { name: /Video guide/ })).toBeNull();
      expect(within(nav).getByText('Video guide')).toBeVisible();
      // The pages shipped in #926 are real links.
      expect(within(nav).getByRole('link', { name: /Context/ })).toHaveAttribute('href', '/english-hub/macbeth/context');
      expect(within(nav).getByRole('link', { name: /Final Challenge/ })).toHaveAttribute('href', '/english-hub/macbeth/final-quiz');
      expect(within(nav).queryByText(/Extract walkthrough/)).toBeNull();
      expect(screen.queryByRole('link', { name: 'Back to Overview' })).toBeNull();
      await user.click(within(nav).getByText('Video guide'));
      expect(screen.getByRole('heading', { level: 1, name: 'Plot Summary' })).toBeVisible();
      expect(screen.queryByRole('img', { name: /coming soon/i })).toBeNull();
    } finally {
      mockNav.splice(mockNav.indexOf(future), 1);
    }
  });
});

describe('AdminEnglishHubPage', () => {
  it('keeps create off the landing view and lists articles in the rail', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <AdminEnglishHubPage />
      </MemoryRouter>,
    );

    expect(screen.queryByRole('heading', { name: /How to publish an article/i })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Add article' })).toBeNull();
    expect(screen.getByText(/Select an article in the sidebar/i)).toBeVisible();
    expect(screen.getByRole('button', { name: 'New article' })).toBeVisible();
    expect(screen.queryByRole('button', { name: /Collapse sidebar/i })).toBeNull();
    expect(screen.getByRole('link', { name: /Open hub/i })).toHaveAttribute('href', '/english-hub');

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Macbeth/i })).toBeVisible();
    });

    await user.click(screen.getByRole('button', { name: /Macbeth/i }));
    expect(await screen.findByRole('button', { name: 'Preview' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Open overview' })).toHaveAttribute(
      'href',
      '/english-hub/macbeth/overview',
    );
    await user.click(screen.getByRole('button', { name: 'Preview' }));
    expect(await screen.findByRole('heading', { name: /Preview — Hero banner/i })).toBeVisible();
  });

  // 20s, not the 5s default: this one types through the whole editor and is the only test in the
  // suite that misses the default when the full 137-file run has the machine busy (#836).
  it('edits each Overview section and adds a character with a picture', { timeout: 20_000 }, async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <AdminEnglishHubPage />
      </MemoryRouter>,
    );
    await waitFor(() => expect(screen.getByRole('button', { name: /Macbeth/i })).toBeVisible());
    await user.click(screen.getByRole('button', { name: /Macbeth/i }));
    expect(await screen.findByRole('heading', { name: /Hero banner/i })).toBeVisible();
    expect(screen.getByRole('button', { name: /Key facts/i })).toBeVisible();
    expect(screen.getByRole('button', { name: /Revision tip/i })).toBeVisible();
    expect(screen.getByRole('button', { name: /YouTube video/i })).toBeVisible();

    await user.click(screen.getByRole('button', { name: /YouTube video/i }));
    expect(screen.getByText(/How to add a video/i)).toBeVisible();
    expect(screen.getByLabelText(/YouTube link or video id/i)).toBeVisible();

    await user.click(screen.getByRole('button', { name: /About card/i }));
    expect((screen.getByLabelText('About text') as HTMLTextAreaElement).value).toMatch(
      /Macbeth is a short, brutal tragedy/i,
    );

    await user.click(screen.getByRole('button', { name: /Historical context/i }));
    expect(screen.getByLabelText('Heading')).toHaveValue('Historical context');
    expect((screen.getByLabelText('Body') as HTMLTextAreaElement).value).toMatch(/Written around 1606/i);
    expect(screen.getByLabelText(/Historical context image/i)).toBeVisible();
    expect(screen.getByRole('button', { name: /Save context image/i })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: /FAQFrequently asked questions/i }));
    expect(screen.getByDisplayValue(/What is Macbeth about in one sentence/i)).toBeVisible();

    await user.click(screen.getByRole('button', { name: /Theme cards/i }));
    expect(screen.getByLabelText('Banner title')).toHaveValue('Key themes');
    expect((screen.getByLabelText('Banner text') as HTMLTextAreaElement).value).toMatch(
      /Explore the central themes in Macbeth/i,
    );
    expect(screen.getByRole('button', { name: /Import Overview themes to CMS/i })).toBeVisible();
    expect(screen.getByText(/Ambition/)).toBeVisible();

    await user.click(screen.getByRole('button', { name: /^Characters\s*Banner/i }));
    expect(screen.getByLabelText('Banner title')).toHaveValue('Main characters');
    expect((screen.getByLabelText('Banner text') as HTMLTextAreaElement).value).toMatch(/Meet the key characters in Macbeth/i);
    expect(screen.getByRole('button', { name: /Import Overview characters to CMS/i })).toBeVisible();
    expect(screen.getByText(/Lady Macbeth/)).toBeVisible();
    expect(screen.getByText(/Character portrait image/i)).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Edit Lady Macbeth' }));
    expect(screen.getByLabelText('Name')).toHaveValue('Lady Macbeth');
    await user.clear(screen.getByLabelText('Name'));
    await user.type(screen.getByLabelText('Name'), 'Lady M');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => {
      expect(screen.getByLabelText(/Add image for Lady M/i)).toBeVisible();
    });

    await user.type(screen.getByLabelText('Name'), 'Duncan');
    await user.click(screen.getByRole('button', { name: 'Add character' }));
    await waitFor(() => {
      expect(screen.getByLabelText(/Add image for Duncan/i)).toBeVisible();
    });

    await user.click(screen.getByRole('button', { name: /Hero banner/i }));
    const pageTitle = screen.getByLabelText('Page title');
    expect(pageTitle).toHaveValue('Plot Summary');
    await user.clear(pageTitle);
    await user.type(pageTitle, 'Macbeth at a Glance');
    await user.click(screen.getByRole('button', { name: 'Save hero banner' }));
    await waitFor(() => {
      expect(screen.getByLabelText('Page title')).toHaveValue('Macbeth at a Glance');
    });
  });

  it('opens hub card preview in a modal', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <AdminEnglishHubPage />
      </MemoryRouter>,
    );
    await user.click(screen.getByRole('button', { name: 'New article' }));
    expect(screen.getByRole('button', { name: /Preview hub card/i })).toBeVisible();
    const cover = document.querySelector('input[type="file"]');
    expect(cover).not.toBeNull();
    await user.upload(cover as HTMLInputElement, new File(['cover'], 'main banner.png', { type: 'image/png' }));
    await waitFor(() => {
      expect(document.querySelector('img[src^="data:image"]')).not.toBeNull();
    });
    await user.click(screen.getByRole('button', { name: /Preview hub card/i }));
    expect(await screen.findByRole('heading', { name: /Preview/i })).toBeVisible();
  });
});

describe('overviewBandOf', () => {
  it('reads the band tag from secondaryHref', () => {
    expect(overviewBandOf({ secondaryHref: 'hub-band:characters' })).toBe('characters');
    expect(overviewBandOf({ secondaryHref: 'hub-band:themes' })).toBe('themes');
    expect(overviewBandOf({ secondaryHref: '' })).toBe('plot');
  });
});

describe('youtubeVideoId', () => {
  it('accepts watch URLs, short links, and bare ids', async () => {
    const { youtubeVideoId } = await import('../types');
    expect(youtubeVideoId('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(youtubeVideoId('https://youtu.be/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(youtubeVideoId('dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(youtubeVideoId('not-a-link')).toBeNull();
  });
});

describe('sanitizeImageFile', () => {
  it('strips spaces from the file name', () => {
    const next = sanitizeImageFile(new File(['x'], 'main banner.png', { type: 'image/png' }));
    expect(next.name).toBe('main-banner.png');
  });
});

describe('putInUploads', () => {
  it('saves through POST /api/upload into english-hub', async () => {
    const saved = await putInUploads(new File(['x'], 'main banner.png', { type: 'image/png' }));
    expect(saved.url).toMatch(/^\/api\/uploads\/english-hub\//);
    expect(saved.public_id).toMatch(/^english-hub\//);
  });
});
