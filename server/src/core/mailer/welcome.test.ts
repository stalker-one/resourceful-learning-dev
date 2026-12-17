import { describe, expect, it, vi } from 'vitest';
import type { Mail, Mailer } from './index.js';
import { firstNameOf, sendWelcomeEmail, welcomeEmail } from './welcome.js';

const SITE = 'https://learning.example.test/';

describe('the welcome email (#1084)', () => {
  it('greets a member by first name only', () => {
    expect(firstNameOf('Sara Khan')).toBe('Sara');
    expect(firstNameOf('  sara   khan ')).toBe('Sara');
    expect(firstNameOf("Siobhán O'Neill")).toBe('Siobhán');
    expect(firstNameOf('Anne-Marie Smith')).toBe('Anne-Marie');
    const mail = welcomeEmail({ email: 'sara@example.test', name: 'Sara Khan' }, SITE);
    expect(mail.to).toBe('sara@example.test');
    expect(mail.subject).toBe('Welcome to Resourceful Learning');
    expect(mail.text).toContain('Hi Sara,');
    expect(mail.html).toContain('Hi Sara,');
    expect(mail.text).not.toContain('Khan');
  });

  it('falls back to a friendly greeting without a usable name', () => {
    for (const name of ['', null, undefined, 'evil.example', 'https://evil.example', '<b>Sam</b>', '12345']) {
      expect(welcomeEmail({ email: 'a@example.test', name }, SITE).text).toContain('Hi there,');
    }
  });

  it('carries the whole message, the trial link and the support address', () => {
    const { text, html } = welcomeEmail({ email: 'a@example.test', name: 'Sam' }, SITE);
    for (const line of [
      'Activate your 30-day free trial',
      'Follow a clear learning path.',
      'Browse over 1,400 PowerPoint presentations',
      'Coming soon: spelling games!',
      'Keep your early membership price.',
      'Happy learning,',
      'The Resourceful Learning Team',
    ]) {
      expect(text).toContain(line);
    }
    expect(text).toContain('https://learning.example.test/pricing?plan=full-access');
    expect(text).toContain('Email the Resourceful Learning team: support@resourcefullearning.co.uk');
    expect(html).toContain('href="https://learning.example.test/pricing?plan=full-access"');
    expect(html).toContain('href="mailto:support@resourcefullearning.co.uk"');
    expect(html).toContain('<strong');
  });

  it('never throws when the mailer does', async () => {
    const mailer: Mailer = {
      enabled: true,
      send: vi.fn(async (_mail: Mail): Promise<boolean> => {
        throw new Error('smtp down');
      }),
    };
    await expect(sendWelcomeEmail(mailer, { email: 'a@example.test', name: 'Sam' }, SITE)).resolves.toBe(false);
  });
});
