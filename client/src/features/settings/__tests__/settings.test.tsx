/** @vitest-environment jsdom */
import { render, screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { SessionProvider } from '../../../core/session';
import { userMenuItemsFor } from '../../../core/shell/appNav';
import { api } from '../../../mock/apiPath';
import { server } from '../../../test/msw/server';
import { settingsCardsFor, settingsHubCopy } from '../catalogue';
import SettingsPage from '../pages/SettingsPage';
import { getSettingsPrefs, updateSettingsPrefs } from '../prefs';
import { saveLearnerCurriculum } from '../../../utils/learnerCurriculum';

function signInAs(role: string, name = 'Amaan Khan') {
  server.use(
    http.get(api('/api/auth/me'), () =>
      HttpResponse.json({ loggedIn: true, user: { id: 'usr_1', name, role, email: 'amaan@example.com' } }),
    ),
  );
}

function renderSettings() {
  return render(
    <SessionProvider>
      <MemoryRouter initialEntries={['/settings']}>
        <Routes>
          <Route path="/settings" element={<SettingsPage />} />
        </Routes>
      </MemoryRouter>
    </SessionProvider>,
  );
}

describe('settings catalogue', () => {
  it('lists student and parent hubs from the mock', () => {
    expect(settingsCardsFor('student').map((card) => card.title)).toEqual([
      'My Profile',
      'Account & Security',
      'Friends & Privacy',
      'Leaderboards',
      'Subscription & Billing',
      'Affiliate programme',
      'Notifications',
      'Preferences',
    ]);
    expect(settingsCardsFor('parent').map((card) => card.title)).toEqual([
      'My Account',
      'Child Accounts',
      'Learning Goals',
      'Safety & Privacy',
      'Subscription & Billing',
      'Affiliate programme',
      'Notifications',
    ]);
    expect(settingsHubCopy('parent').whoCaption).toBe('Parent Account');
    expect(settingsCardsFor('teacher').map((card) => card.title)).toEqual([
      'My Account',
      'Class & students',
      'Leaderboards',
      'Subscription & Billing',
      'Affiliate programme',
      'Notifications',
      'Preferences',
    ]);
  });
});

describe('account menu', () => {
  it('opens Settings without a Soon badge', () => {
    const item = userMenuItemsFor('student').find((entry) => entry.id === 'settings');
    expect(item).toMatchObject({ to: '/settings', label: 'Settings' });
    expect(item?.badge).toBeUndefined();
    expect(item?.disabled).toBeFalsy();
  });
});

describe('Settings page', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('shows the student hub cards', async () => {
    signInAs('student');
    saveLearnerCurriculum({ keyStage: 'KS3', yearGroupName: 'Year 9', markOnboardingComplete: true });
    renderSettings();
    expect(await screen.findByRole('heading', { name: 'Settings' })).toBeVisible();
    expect(screen.getByText('Manage your account and learning preferences.')).toBeVisible();
    expect(screen.getByText('Year 9')).toBeVisible();
    expect(screen.getByRole('link', { name: /My Profile/ })).toHaveAttribute('href', '/profile');
    expect(screen.getByRole('link', { name: /Account & Security/ })).toHaveAttribute('href', '/settings/account');
    expect(screen.getByRole('link', { name: /Friends & Privacy/ })).toHaveAttribute('href', '/profile');
  });

  it('shows the parent hub cards', async () => {
    signInAs('parent', 'Samina');
    renderSettings();
    expect(await screen.findByRole('heading', { name: 'Settings' })).toBeVisible();
    expect(screen.getByText("Manage your account and your children's learning.")).toBeVisible();
    expect(screen.getByRole('link', { name: /Child Accounts/ })).toHaveAttribute('href', '/parent');
    // Every role now lands on the same billing centre rather than a role-specific page (#780).
    expect(screen.getByRole('link', { name: /Subscription & Billing/ })).toHaveAttribute('href', '/billing');
  });
});

describe('settings prefs', () => {
  beforeEach(() => localStorage.clear());

  it('persists notification and preference toggles', () => {
    expect(getSettingsPrefs().learningReminders).toBe(true);
    updateSettingsPrefs({ learningReminders: false, reduceMotion: true });
    expect(getSettingsPrefs()).toMatchObject({ learningReminders: false, reduceMotion: true, streakAlerts: true });
  });
});
