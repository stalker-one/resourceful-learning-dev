// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, it } from 'vitest';
import ComingSoon from './ComingSoon.jsx';
import { assertNoSeriousAxeViolations } from '../test/axe';

afterEach(() => cleanup());

describe('ComingSoon a11y', () => {
  it('has no serious or critical axe violations', async () => {
    const { container } = render(
      <MemoryRouter>
        <ComingSoon />
      </MemoryRouter>,
    );
    await screen.findByRole('heading', { name: 'Coming Soon' });
    await screen.findByRole('presentation'); // decorative banner
    await assertNoSeriousAxeViolations(container);
  });
});
