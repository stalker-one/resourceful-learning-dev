// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TOPIC_PART_MIN_SECONDS } from '../../../core/skill-quest/topicEngagement';
import { LessonPartProgress } from './LessonPartProgress';

afterEach(() => cleanup());

describe('LessonPartProgress', () => {
  it('shows Mark complete on slides and records a tap', () => {
    const onMarkComplete = vi.fn();
    render(
      <LessonPartProgress part="slides" seconds={12} done={false} onMarkComplete={onMarkComplete} />,
    );
    expect(screen.getByRole('button', { name: 'Mark complete' })).toBeVisible();
    expect(screen.getByText(`Time on this section: 12s / ${TOPIC_PART_MIN_SECONDS}s`)).toBeVisible();
    expect(screen.getByRole('progressbar', { name: 'Slides progress 13%' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Mark complete' }));
    expect(onMarkComplete).toHaveBeenCalledTimes(1);
  });

  it('keeps the bar after a manual mark and lets the student undo', () => {
    const onUndo = vi.fn();
    render(
      <LessonPartProgress
        part="worksheet"
        seconds={0}
        done
        marked
        onMarkComplete={() => {}}
        onUndo={onUndo}
      />,
    );
    expect(screen.getByRole('progressbar', { name: 'Worksheet progress 100%' })).toBeVisible();
    expect(screen.getByText(/Marked complete/)).toBeVisible();
    expect(screen.getByText(`Time on this section: 0s / ${TOPIC_PART_MIN_SECONDS}s`)).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(onUndo).toHaveBeenCalledTimes(1);
  });

  it('shows Done when the timer finished without a manual mark', () => {
    render(
      <LessonPartProgress part="video" seconds={TOPIC_PART_MIN_SECONDS} done onMarkComplete={() => {}} />,
    );
    expect(screen.getByRole('progressbar', { name: 'Video progress 100%' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
    expect(screen.getByText('Done')).toBeVisible();
  });
});
