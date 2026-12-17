// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, it, vi } from 'vitest';
import ToolsHubPage from './ToolsHubPage';
import { assertNoSeriousAxeViolations } from '../../../test/axe';

vi.mock('../../../utils/api.js', () => ({
  adminMe: vi.fn().mockResolvedValue({ loggedIn: true }),
  adminLogout: vi.fn(),
}));

afterEach(() => cleanup());

describe('Tools Hub a11y', () => {
  it('has no serious or critical axe violations', async () => {
    const { container } = render(
      <MemoryRouter>
        <ToolsHubPage />
      </MemoryRouter>,
    );
    await screen.findByRole('heading', { level: 1, name: /Tools Hub/ });
    await assertNoSeriousAxeViolations(container);
  });
});
