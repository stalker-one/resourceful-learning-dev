/**
 * #1001: the Music Video page (a link or an uploaded file), its admin editor, and the Overview's
 * historical context shown as paragraphs.
 */

import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { MusicVideoAdmin } from '../components/admin/MusicVideoAdmin';
import { OverviewContext } from '../components/OverviewContext';
import { videoEmbedUrl } from '../content/video';
import { englishHubHandlers } from '../mock/handlers';
import { mockArticles, mockNav } from '../mock/fixtures';
import ArticleSectionPage from '../pages/ArticleSectionPage';
import type { EnglishHubArticle, MusicVideoData } from '../types';
import { emptyMusicVideo } from '../types';

const server = setupServer(...englishHubHandlers);

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const macbeth = mockArticles.find((a) => a.slug === 'macbeth')!;
const navItem = mockNav.find((n) => n.key === 'music-video')!;

function withVideo(video: Partial<MusicVideoData>): EnglishHubArticle {
  return { ...macbeth, musicVideo: { ...emptyMusicVideo(), ...video } };
}

function openPage(article: EnglishHubArticle) {
  server.use(
    http.get('*/api/english-hub/articles/macbeth/sections/music-video', () =>
      HttpResponse.json({
        article,
        nav: mockNav,
        section: {
          id: 'sec_music',
          articleId: article.id,
          ...navItem,
          pageEyebrow: 'EXPLORE',
          pageTitle: 'Music Video',
          pageDescription: '',
          bannerImageUrl: '',
          published: true,
        },
        blocks: [],
      }),
    ),
  );
  return render(
    <MemoryRouter initialEntries={['/english-hub/macbeth/music-video']}>
      <Routes>
        <Route path="/english-hub/:slug/:sectionKey" element={<ArticleSectionPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('the Music Video page', () => {
  it('is in the sidebar under Explore and plays a YouTube link', async () => {
    openPage(withVideo({ title: 'The Macbeth Song', intro: 'The plot in four minutes.', linkUrl: 'https://youtu.be/dQw4w9WgXcQ' }));
    expect(await screen.findByRole('heading', { level: 2, name: 'The Macbeth Song' })).toBeVisible();
    expect(screen.getByText('The plot in four minutes.')).toBeVisible();
    expect(screen.getByTitle('The Macbeth Song')).toHaveAttribute('src', 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
    const nav = screen.getByRole('navigation', { name: 'Macbeth sections' });
    expect(within(nav).getByRole('link', { name: /Music Video/ })).toHaveAttribute('href', '/english-hub/macbeth/music-video');
  });

  it('plays the uploaded file when the admin chose it', async () => {
    openPage(withVideo({ title: 'Song', source: 'file', fileUrl: '/api/uploads/english-hub/song.mp4', linkUrl: 'https://youtu.be/dQw4w9WgXcQ' }));
    const player = await screen.findByLabelText('Song', { selector: 'video' });
    expect(player.tagName).toBe('VIDEO');
    expect(player.getAttribute('src')).toContain('/api/uploads/english-hub/song.mp4');
  });

  it('says it is not published yet when there is no video', async () => {
    openPage(withVideo({}));
    expect(await screen.findByText(/has not been published here yet/)).toBeVisible();
  });

  it('embeds Vimeo links too, and nothing else', () => {
    expect(videoEmbedUrl('https://vimeo.com/76979871')).toBe('https://player.vimeo.com/video/76979871');
    expect(videoEmbedUrl('https://example.com/video')).toBeNull();
  });
});

describe('the Music Video editor', () => {
  it('saves the link, title and intro, and uploads a file', async () => {
    const patches: unknown[] = [];
    let uploaded = false;
    server.use(
      http.patch('*/api/english-hub/articles/:id', async ({ request }) => {
        const body = (await request.json()) as { musicVideo: Partial<MusicVideoData> };
        patches.push(body);
        return HttpResponse.json(withVideo(body.musicVideo));
      }),
      http.post('*/api/english-hub/articles/:id/music-video/file', () => {
        uploaded = true;
        return HttpResponse.json(withVideo({ source: 'file', fileUrl: '/api/uploads/english-hub/x.mp4' }), { status: 201 });
      }),
    );
    const onSaved = vi.fn();
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <MusicVideoAdmin article={macbeth} onSaved={onSaved} />
      </MemoryRouter>,
    );

    await user.type(screen.getByLabelText('Title'), 'The Macbeth Song');
    await user.type(screen.getByLabelText('YouTube or Vimeo link'), 'https://example.com/clip');
    await user.click(screen.getByRole('button', { name: 'Save Music Video' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Paste a YouTube or Vimeo link.');

    await user.clear(screen.getByLabelText('YouTube or Vimeo link'));
    await user.type(screen.getByLabelText('YouTube or Vimeo link'), 'https://youtu.be/dQw4w9WgXcQ');
    await user.click(screen.getByRole('button', { name: 'Save Music Video' }));
    await waitFor(() =>
      expect(patches).toContainEqual({
        musicVideo: { title: 'The Macbeth Song', intro: '', source: 'link', linkUrl: 'https://youtu.be/dQw4w9WgXcQ' },
      }),
    );
    expect(onSaved).toHaveBeenCalled();

    await user.upload(screen.getByLabelText('Video file'), new File(['x'], 'song.mp4', { type: 'video/mp4' }));
    await user.click(screen.getByRole('button', { name: 'Upload video' }));
    await waitFor(() => expect(uploaded).toBe(true));
    expect(await screen.findByText(/A file is uploaded/)).toBeVisible();
    expect(screen.getByRole('radio', { name: 'The uploaded file' })).toBeChecked();
  });
});

describe('the Overview historical context', () => {
  it('shows each paragraph the import kept', () => {
    render(<OverviewContext heading="Historical context" body={'King James I feared witches.\n\nThe Gunpowder Plot was fresh.'} />);
    expect(screen.getByText('King James I feared witches.').tagName).toBe('P');
    expect(screen.getByText('The Gunpowder Plot was fresh.').tagName).toBe('P');
  });
});
