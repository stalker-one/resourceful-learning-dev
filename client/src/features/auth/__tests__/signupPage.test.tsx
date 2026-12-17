/** @vitest-environment jsdom */
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import SignupPage from '../pages/SignupPage';

describe('SignupPage', () => {
  it('shows personal flow with role cards and school link', () => {
    render(
      <MemoryRouter initialEntries={['/signup']}>
        <SignupPage />
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { name: 'Create your account' })).toBeInTheDocument();
    expect(screen.getByText(/Creating an account is free/i)).toBeInTheDocument();
    expect(screen.getByText(/In the password box above/i)).toBeInTheDocument();
    expect(screen.getByText(/symbol \(for example ! @ # \$\)/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /School \/ Tuition centre/i }).getAttribute('href')).toContain('mode=school');
    expect(screen.getByText('Student', { selector: 'span' })).toBeInTheDocument();
  });

  it('carries a referral code onto the school form instead of dropping it', () => {
    render(
      <MemoryRouter initialEntries={['/signup?aff=W2T4EEY']}>
        <SignupPage />
      </MemoryRouter>,
    );

    // Following an affiliate link and then clicking "School" used to rebuild the query from
    // `mode` and `next` alone, losing the code and the sign-up the affiliate earned (#810).
    const schoolLink = screen.getByRole('link', { name: /School \/ Tuition centre/i });
    expect(schoolLink.getAttribute('href')).toContain('mode=school');
    expect(schoolLink.getAttribute('href')).toContain('aff=W2T4EEY');
  });

  it('carries a school referral code the same way', () => {
    render(
      <MemoryRouter initialEntries={['/signup?ref=ABC123']}>
        <SignupPage />
      </MemoryRouter>,
    );
    expect(
      screen.getByRole('link', { name: /School \/ Tuition centre/i }).getAttribute('href'),
    ).toContain('ref=ABC123');
  });

  it('keeps the code on the way back to the personal form, and on the sign-in link', () => {
    render(
      <MemoryRouter initialEntries={['/signup?mode=school&aff=W2T4EEY']}>
        <SignupPage />
      </MemoryRouter>,
    );

    const links = screen.getAllByRole('link');
    const hrefs = links.map((link) => link.getAttribute('href') ?? '');
    // Whichever way they bounce between the two forms, the code travels with them.
    expect(hrefs.some((href) => href.includes('aff=W2T4EEY') && !href.includes('mode=school'))).toBe(
      true,
    );
  });

  it('shows school administrator form when mode=school', () => {
    render(
      <MemoryRouter initialEntries={['/signup?mode=school']}>
        <SignupPage />
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { name: 'Register your school' })).toBeInTheDocument();
    expect(screen.getByLabelText(/School or tuition centre name/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Personal account' })).toBeInTheDocument();
  });
});
