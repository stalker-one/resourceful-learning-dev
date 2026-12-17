/** @vitest-environment jsdom */
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import LoginPage from '../pages/LoginPage';

describe('Login page', () => {
  it('shows the branded sign-in card without the poster', () => {
    render(
      <MemoryRouter initialEntries={['/login?role=parent']}>
        <LoginPage />
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
    expect(screen.getByText('Welcome back 👋')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Parent' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('radio', { name: 'Parent' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Teacher' })).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Enter your email address')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Enter your password')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Forgot password?' })).toHaveAttribute('href', '/forgot-password');
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Google' })).toBeDisabled();
    expect(screen.getByRole('link', { name: 'Create an account' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Resourceful Learning' })).toHaveAttribute('src', '/logos/logo-new.png');
    expect(document.querySelector('img[src="/images/login-signup-new-img.png"]')).toBeNull();
  });
});
