/** @vitest-environment jsdom */
import '@testing-library/jest-dom/vitest';
import { render, screen, within } from '@testing-library/react';
import { IoFlashOutline, IoSchoolOutline, IoTrophyOutline } from 'react-icons/io5';
import { describe, expect, it } from 'vitest';
import { ToolBenefits } from './ToolBenefits';

describe('ToolBenefits (#1194)', () => {
  it('lists each reason with its line, and colours the ones that name no colour in turn', () => {
    render(
      <ToolBenefits
        items={[
          { icon: IoFlashOutline, title: 'Save time', text: 'A few minutes is enough' },
          { icon: IoSchoolOutline, title: 'Curriculum aligned' },
          { icon: IoTrophyOutline, title: 'Achieve more', tone: 'rose' },
        ]}
      />,
    );
    const items = screen.getAllByRole('listitem');
    expect(items.map((item) => item.textContent)).toEqual(['Save timeA few minutes is enough', 'Curriculum aligned', 'Achieve more']);
    expect(within(items[0]!).getByText('A few minutes is enough')).toBeInTheDocument();
    const marks = items.map((item) => item.querySelector('[aria-hidden]')!.className);
    expect(marks[0]).toMatch(/blue/);
    expect(marks[1]).toMatch(/green/);
    expect(marks[2]).toMatch(/rose/);
  });
});
