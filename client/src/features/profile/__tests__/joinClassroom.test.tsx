/** @vitest-environment jsdom */
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { JoinClassroomCard } from '../components/JoinClassroomCard';

vi.mock('../../classrooms/api', () => ({
  listMyClassrooms: vi.fn().mockResolvedValue([
    { id: '1', name: 'Year 8 Science', code: 'KAREN-7B24', teacherName: 'Karen', joinedAt: null },
  ]),
  joinClassroom: vi.fn(),
}));

afterEach(() => cleanup());

describe('JoinClassroomCard', () => {
  it('shows joined classes with teacher name and manage classes', async () => {
    render(<JoinClassroomCard />);
    expect(await screen.findByRole('heading', { name: 'Join your class' })).toBeVisible();
    expect(screen.getByText('Year 8 Science')).toBeVisible();
    expect(screen.getByText(/Teacher: Karen/)).toBeVisible();
    expect(screen.getByRole('button', { name: 'Manage classes' })).toBeVisible();
  });
});
