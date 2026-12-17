import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { Tooltip } from './Tooltip';

describe('Tooltip', () => {
  it('appears on focus, describes the trigger, and hides on Escape', async () => {
    render(
      <Tooltip content="RL picks the best mix for the topic">
        <button type="button">Info</button>
      </Tooltip>,
    );
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
    await userEvent.tab();
    expect(screen.getByRole('tooltip')).toHaveTextContent('RL picks the best mix for the topic');
    expect(screen.getByRole('button', { name: 'Info' })).toHaveAccessibleDescription('RL picks the best mix for the topic');
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  });
});
