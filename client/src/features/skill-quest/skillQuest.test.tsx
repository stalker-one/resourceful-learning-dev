// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SkillQuestHero } from './components/SkillQuestHero';
import { bannerCopy, inferBannerKind, isGcseHub, isKs3Hub, isLowerYearsHub } from './heroCopy';
import { SubjectGrid } from './components/SubjectGrid';
import { TopicProgress } from './components/TopicProgress';
import { FinalChallenge } from './components/FinalChallenge';

vi.mock('framer-motion', () => ({
  motion: {
    button: ({ children, ...props }: any) => <button {...props}>{children}</button>,
    div: ({ children, ...props }: any) => <div {...props}>{children}</div>,
  },
  AnimatePresence: ({ children }: any) => children,
}));

afterEach(() => cleanup());

const cardClass = 'bg-white rounded-2xl';

const topicProgressBase = {
  cardClass,
  selectedUnitId: 'u1',
  selectedUnitIndex: 0,
  selectedUnitName: 'Unit 1',
  completedTopics: 0,
  totalTopics: 0,
  skills: [] as { id: string }[],
  topicsToRender: [] as { id: string }[],
  learningTopics: [] as { id: string }[],
  showAllTopics: false,
  onToggleShowAll: () => {},
  onTopicClick: () => {},
  finalTestTopic: null,
  selectedGradeName: 'Year 7',
  selectedSubjectKey: 'maths',
  selectedSubject: { id: 's1', name: 'Maths', key: 'maths' },
  canStartFinal: false,
  unitTrophySrc: '',
  usingTrophyAvatar: false,
  onSetTrophyAsAvatar: () => {},
  unitQuizDisabled: true,
  unitQuizLabel: 'Complete 3 more topics to unlock',
  onStartFinal: () => {},
};

describe('Skill Quest main states', () => {
  it('opens Year 3 on the KS2 adventure banner', () => {
    render(<SkillQuestHero gradeName="Year 3" keyStage="KS2" />);
    expect(screen.getByRole('heading', { level: 1, name: 'Learn, Practise and Achieve!' })).toBeVisible();
    expect(screen.getByText('KEY STAGE 2 LEARNING HUB')).toBeVisible();
    expect(screen.getByText(/Years 3, 4, 5 and 6/)).toBeVisible();
    expect(document.querySelector('img[src="/images/ks2-banner.png"]')).not.toBeNull();
  });

  it('opens Year 7 on the KS3 classroom portal art', () => {
    expect(bannerCopy('Year 3', 'KS2').image).toBe('/images/ks2-banner.png');
    expect(bannerCopy('Year 7', 'KS3').image).toBe('/images/ks3-banner.jpeg');
    expect(isKs3Hub('Year 8', 'KS3')).toBe(true);
    expect(isKs3Hub('Year 3', 'KS2')).toBe(false);
  });

  it('opens GCSE on the older-learner banner', () => {
    render(<SkillQuestHero gradeName="Year 11" keyStage="GCSE" />);
    expect(screen.getByRole('heading', { level: 1, name: 'Your GCSE Success Starts Here' })).toBeVisible();
    expect(screen.getByText('GCSE RESOURCE HUB')).toBeVisible();
    expect(screen.getByText(/prepare for your GCSEs/)).toBeVisible();
    expect(document.querySelector('img[src="/art/banners/skill-quest-exam.jpg"]')).not.toBeNull();
  });

  it('keeps a short name when the hub is embedded', () => {
    render(<SkillQuestHero visible={false} gradeName="Year 3" />);
    expect(screen.getByRole('heading', { level: 1, name: 'SkillQuest' })).toBeVisible();
    expect(screen.queryByText('Learn, Practise and Achieve!')).not.toBeInTheDocument();
  });

  it('gives the compact heading a path of Learn, Practise and Master', () => {
    render(<SkillQuestHero visible={false} gradeName="Year 3" />);
    expect(screen.getByText('Choose a subject. Learn, practise and level up!')).toBeVisible();
    expect(screen.getByText('Learn')).toBeVisible();
    expect(screen.getByText('Practise')).toBeVisible();
    expect(screen.getByText('Master')).toBeVisible();
  });

  it('picks the banner from the year, not a fixed picture', () => {
    expect(inferBannerKind('Year 3', 'KS2')).toBe('primary');
    expect(inferBannerKind('Year 8', 'KS3')).toBe('primary');
    expect(inferBannerKind('Year 11', 'GCSE')).toBe('exam');
    expect(inferBannerKind('Year 13', 'A Level')).toBe('exam');
    expect(bannerCopy('Year 7', 'KS3').eyebrow).toBe('KEY STAGE 3 LEARNING HUB');
    expect(bannerCopy('Year 12', 'A Level').title).toBe('Your A Level Success Starts Here');
    expect(isGcseHub('Year 11', 'GCSE')).toBe(true);
    expect(isGcseHub('Year 13', 'A Level')).toBe(false);
    expect(isGcseHub('Year 7', 'KS3')).toBe(false);
    expect(isLowerYearsHub('Year 3', 'KS2')).toBe(true);
    expect(isLowerYearsHub('Year 11', 'GCSE')).toBe(false);
  });

  it('shows empty subjects', () => {
    const { container } = render(
      <SubjectGrid subjects={[]} selectedSubjectId="" onSelect={() => {}} />,
    );
    expect(screen.getByTestId('empty-subjects')).toHaveTextContent('No subjects found');
    expect(container).toMatchSnapshot();
  });

  it('fills leftover subject cells with the brand quote when a year has three subjects', () => {
    const three = [
      { id: 'm', name: 'Maths' },
      { id: 'e', name: 'English' },
      { id: 's', name: 'Science' },
    ];
    render(<SubjectGrid subjects={three} selectedSubjectId="m" gradeName="Year 5" keyStage="KS2" onSelect={() => {}} />);
    expect(screen.getByText('Small steps lead to big futures.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Year 5 Maths' })).toBeInTheDocument();
  });

  it('keeps English open on every year — no Coming soon badge (#912)', () => {
    const three = [
      { id: 'm', name: 'Maths', key: 'maths' },
      { id: 'e', name: 'English', key: 'english' },
      { id: 's', name: 'Science', key: 'science' },
    ];
    for (const [gradeName, keyStage] of [
      ['Year 2', 'KS1'],
      ['Year 5', 'KS2'],
      ['Year 11', 'GCSE'],
      ['Reception', 'EYFS'],
      ['Year 7', 'KS3'],
    ] as const) {
      const { unmount } = render(
        <SubjectGrid
          subjects={three}
          selectedSubjectId="e"
          gradeName={gradeName}
          keyStage={keyStage}
          onSelect={() => {}}
        />,
      );
      expect(screen.getByRole('button', { name: `${gradeName} English` })).not.toBeDisabled();
      expect(screen.queryByText('Coming soon')).not.toBeInTheDocument();
      unmount();
    }
  });

  it('does not show the quote when four subjects already fill the row', () => {
    const four = [
      { id: 'm', name: 'Maths' },
      { id: 'e', name: 'English' },
      { id: 's', name: 'Science' },
      { id: 'c', name: 'Computing' },
    ];
    render(<SubjectGrid subjects={four} selectedSubjectId="m" onSelect={() => {}} />);
    expect(screen.queryByText('Small steps lead to big futures.')).not.toBeInTheDocument();
  });

  it('shows loading topics', () => {
    render(<TopicProgress {...topicProgressBase} loadingSkills error="" />);
    expect(within(screen.getByTestId('topics-loading')).getByRole('status')).toBeInTheDocument();
    expect(within(screen.getByTestId('topics-loading')).getByText('Loading...')).toBeInTheDocument();
  });

  it('shows empty unit topics', () => {
    render(
      <TopicProgress {...topicProgressBase} loadingSkills={false} error="" skills={[]} />,
    );
    // Assert the empty copy only — full DOM snapshots break on react-icons SVG path churn.
    expect(screen.getByTestId('topics-empty')).toHaveTextContent('No topics found');
  });

  it('locks the unit quiz until topics are complete', () => {
    render(
      <FinalChallenge
        finalTestTopic={{ id: 'final', name: 'Test' }}
        selectedGradeName="Year 7"
        selectedSubjectKey="maths"
        selectedSubject={{ id: 's1', name: 'Maths', key: 'maths' }}
        selectedUnitIndex={0}
        canStartFinal={false}
        unitTrophySrc=""
        usingTrophyAvatar={false}
        onSetTrophyAsAvatar={() => {}}
        unitQuizDisabled
        unitQuizLabel="Complete 3 more topics to unlock"
        onStart={() => {}}
      />,
    );
    const cta = screen.getByTestId('unit-quiz-cta');
    expect(cta).toBeDisabled();
    expect(cta).toHaveTextContent('Locked');
  });

  it('unlocks the unit quiz when the unit is completed', () => {
    const { container } = render(
      <FinalChallenge
        finalTestTopic={{ id: 'final', name: 'Test' }}
        selectedGradeName="Year 7"
        selectedSubjectKey="maths"
        selectedSubject={{ id: 's1', name: 'Maths', key: 'maths' }}
        selectedUnitIndex={0}
        canStartFinal
        unitTrophySrc=""
        usingTrophyAvatar={false}
        onSetTrophyAsAvatar={() => {}}
        unitQuizDisabled={false}
        unitQuizLabel="Start Course Challenge"
        onStart={() => {}}
      />,
    );
    const cta = screen.getByTestId('unit-quiz-cta');
    expect(cta).not.toBeDisabled();
    expect(cta).toHaveTextContent('Start Test');
    expect(container).toMatchSnapshot();
  });

  it('offers the unlocked trophy image as a profile picture', () => {
    const onSetTrophyAsAvatar = vi.fn();
    render(
      <FinalChallenge
        finalTestTopic={null}
        selectedGradeName="Year 7"
        selectedSubjectKey="maths"
        selectedSubject={{ id: 's1', name: 'Maths', key: 'maths' }}
        selectedUnitIndex={0}
        canStartFinal
        unitTrophySrc="/images/year7-maths-trophy/1.png"
        usingTrophyAvatar={false}
        onSetTrophyAsAvatar={onSetTrophyAsAvatar}
        unitQuizDisabled={false}
        unitQuizLabel="Start Course Challenge"
        onStart={() => {}}
      />,
    );
    fireEvent.click(screen.getByTestId('use-trophy-as-avatar'));
    expect(onSetTrophyAsAvatar).toHaveBeenCalledTimes(1);
  });
});
