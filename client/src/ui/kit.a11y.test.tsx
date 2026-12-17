import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, it } from 'vitest';
import { assertNoSeriousAxeViolations } from '../test/axe';
import {
  AppShell,
  Badge,
  Button,
  Card,
  Checkbox,
  Input,
  Modal,
  NotificationsButton,
  ProgressBar,
  SearchBar,
  SegmentedChoice,
  Select,
  Stepper,
  StreakPill,
  Tabs,
  Textarea,
  Toggle,
  UserMenu,
  XpPill,
} from './index';

/** The wizard/runner patterns every tool is built from, composed the way a tool page composes them. */
function KitComposition() {
  return (
    <div>
      <h1>Worksheet builder</h1>
      <Stepper steps={[{ key: 'content', label: 'Content' }, { key: 'options', label: 'Options' }, { key: 'review', label: 'Review' }]} current={1} aria-label="Wizard steps" />
      <SegmentedChoice
        label="Length"
        options={[{ value: 'short', label: 'Short' }, { value: 'long', label: 'Long' }]}
        value="short"
        onChange={() => undefined}
      />
      <Input label="Topic" hint="Pick one topic per worksheet" />
      <Select label="Difficulty" options={[{ value: 'foundation', label: 'Foundation' }, { value: 'higher', label: 'Higher' }]} />
      <Textarea label="Notes" maxLength={200} defaultValue="" />
      <Toggle label="Answer sheet" checked onChange={() => undefined} />
      <Checkbox label="Include hints" />
      <ProgressBar label="Generation" value={42} />
      <Badge tone="info">Coming soon</Badge>
      <Tabs aria-label="Views" tabs={[{ value: 'today', label: 'Today', content: <p>Today</p> }, { value: 'week', label: 'Week', content: <p>Week</p> }]} />
      <Card><p>Card body</p></Card>
      <Button>Generate</Button>
      <Modal open onClose={() => undefined} title="Confirm">Are you sure?</Modal>
    </div>
  );
}

describe('kit accessibility (axe)', () => {
  it('the wizard/runner primitives together have no serious or critical violations', async () => {
    const { container } = render(<KitComposition />);
    await screen.findByRole('dialog', { name: 'Confirm' });
    await assertNoSeriousAxeViolations(container);
  });

  it('the learner app shell with header widgets has no serious or critical violations', async () => {
    const { container } = render(
      <MemoryRouter initialEntries={['/skill-quest']}>
        <AppShell
          nav={[{ label: 'Home', to: '/' }, { label: 'Skills Quest', to: '/skill-quest' }, { label: 'Worksheets', to: '/worksheets', comingSoon: true, secondary: true }]}
          widgets={(
            <>
              <SearchBar onSearch={() => undefined} />
              <StreakPill count={7} />
              <XpPill points={1240} />
              <NotificationsButton />
              <UserMenu name="Amaan Khan" items={[{ id: 'profile', label: 'My profile', to: '/profile' }]} onSignOut={() => undefined} />
            </>
          )}
        >
          <h1>Skills Quest</h1>
        </AppShell>
      </MemoryRouter>,
    );
    await screen.findByRole('navigation', { name: 'Primary' });
    await assertNoSeriousAxeViolations(container);
  });
});
