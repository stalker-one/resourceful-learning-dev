/** @vitest-environment jsdom */
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import PrivacyPolicy from '../PrivacyPolicy';

/**
 * The policy is a promise to regulators and to parents, and the things most easily lost in a
 * redesign are the ones a reader most needs: who processes the data, where it goes and how long
 * it is kept. These assertions are the floor, not the wording.
 */
describe('Privacy Policy', () => {
  const show = () => render(<MemoryRouter><PrivacyPolicy /></MemoryRouter>);

  it('names the standard a service for children is measured against', () => {
    show();
    expect(screen.getByText(/Age Appropriate Design Code/)).toBeInTheDocument();
    expect(screen.getByText(/UK General Data Protection Regulation/)).toBeInTheDocument();
  });

  it('says what the AI tools send, and to whom', () => {
    show();
    expect(screen.getByRole('heading', { name: /Artificial intelligence/i })).toBeInTheDocument();
    // Named in the AI section and again in the sharing list, which is the point.
    expect(screen.getAllByText(/Google \(Gemini\)/).length).toBeGreaterThan(0);
    expect(screen.getByText(/not used to train the provider/)).toBeInTheDocument();
  });

  it('names the processors rather than only their categories', () => {
    show();
    const sharing = screen.getByRole('heading', { name: /Who we share it with/i }).parentElement;
    expect(sharing?.textContent).toContain('Stripe');
    expect(sharing?.textContent).toContain('Google Analytics');
  });

  it('lists the cookies the platform actually sets', () => {
    show();
    for (const name of ['rl_access', 'rl_refresh', 'student_token', 'admin_token', '_ga, _ga_*']) {
      expect(screen.getByText(name)).toBeInTheDocument();
    }
  });

  it('gives retention periods a reader can hold us to', () => {
    show();
    const retention = screen.getByRole('heading', { name: /How long we keep it/i }).parentElement;
    expect(retention?.textContent).toContain('7 years');
    expect(retention?.textContent).toContain('90 days');
  });

  it('points at the regulator and at the Terms', () => {
    show();
    expect(screen.getByRole('link', { name: /ico\.org\.uk/i })).toHaveAttribute('href', 'https://ico.org.uk');
    expect(screen.getByRole('link', { name: /Terms of Service/i })).toHaveAttribute('href', '/terms');
  });
});
