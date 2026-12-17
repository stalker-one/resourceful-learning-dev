import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { act, render } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { useEffect } from 'react';
import ScrollToTop from './ScrollToTop.jsx';

function Jump({ to }: { to: string }) {
  const navigate = useNavigate();
  useEffect(() => { navigate(to); }, [navigate, to]);
  return null;
}

describe('ScrollToTop', () => {
  beforeEach(() => {
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('scrolls to a hash target instead of the page top', async () => {
    const board = document.createElement('section');
    board.id = 'skill-quest';
    document.body.appendChild(board);

    render(
      <MemoryRouter initialEntries={['/skill-quest/topic/1']}>
        <ScrollToTop />
        <Routes>
          <Route path="/skill-quest/topic/1" element={<Jump to="/skill-quest?unit=u1#skill-quest" />} />
          <Route path="/skill-quest" element={<p>hub</p>} />
        </Routes>
      </MemoryRouter>,
    );

    await vi.waitFor(() => {
      expect(board.scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' });
    });
    board.remove();
  });

  it('stays put when only the query changes on the same hash (#1086)', async () => {
    const board = document.createElement('section');
    board.id = 'skill-quest';
    document.body.appendChild(board);
    let go: ReturnType<typeof useNavigate> = () => {};
    function Grab() {
      go = useNavigate();
      return null;
    }

    render(
      <MemoryRouter initialEntries={['/skill-quest?grade=a#skill-quest']}>
        <ScrollToTop />
        <Grab />
      </MemoryRouter>,
    );
    await vi.waitFor(() => expect(board.scrollIntoView).toHaveBeenCalledTimes(1));

    await act(async () => {
      go('/skill-quest?grade=b#skill-quest', { replace: true });
    });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(board.scrollIntoView).toHaveBeenCalledTimes(1);

    // A real move to another anchor or page still scrolls.
    await act(async () => {
      go('/other');
    });
    await vi.waitFor(() => expect(window.scrollTo).toHaveBeenCalled());
    await act(async () => {
      go('/skill-quest?grade=b#skill-quest');
    });
    await vi.waitFor(() => expect(board.scrollIntoView).toHaveBeenCalledTimes(2));
    board.remove();
  });
});
