/**
 * The mailer (#636).
 *
 * The one promise worth testing: **nothing ever pretends to have sent**. Everything else here is
 * nodemailer's job, not ours.
 */

import nodemailer from 'nodemailer';
import { describe, expect, it, vi } from 'vitest';
import { createMailer, redact, senderOf } from './index.js';

const MAIL = { to: 'someone@example.com', subject: 'Hello', text: 'Hi' };

const config = {
  enabled: true,
  host: 'smtp.example.com',
  port: 587,
  user: 'user',
  password: 'secret',
  from: 'noreply@example.com',
};

describe('the mailer', () => {
  it('sends nothing while email is switched off, and says so', async () => {
    const mailer = createMailer({ ...config, enabled: false });

    expect(mailer.enabled).toBe(false);
    // False, not a throw and not a silent true: the caller has to be able to refuse honestly.
    expect(await mailer.send(MAIL)).toBe(false);
  });

  it('refuses to pretend when it is switched on but has nowhere to send', async () => {
    expect(createMailer({ ...config, host: '' }).enabled).toBe(false);
    expect(createMailer({ ...config, from: '' }).enabled).toBe(false);
    expect(await createMailer({ ...config, host: '' }).send(MAIL)).toBe(false);
  });

  it('answers false when the send itself fails, rather than throwing into the request', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    // A host that cannot resolve is the cheapest real failure to provoke. The mailer is enabled —
    // it believes it can send — and still has to answer rather than take the request down.
    const broken = createMailer({ ...config, host: 'smtp.invalid.invalid' });

    expect(broken.enabled).toBe(true);
    await expect(broken.send(MAIL)).resolves.toBe(false);
  }, 20000);
});

describe('the sender (#1088)', () => {
  it('shows our name in the inbox instead of the mailbox', async () => {
    const sendMail = vi.fn(async () => ({}));
    const transport = vi
      .spyOn(nodemailer, 'createTransport')
      .mockReturnValue({ sendMail } as unknown as ReturnType<typeof nodemailer.createTransport>);

    const mailer = createMailer({ ...config, from: 'forms@example.com' });
    expect(await mailer.send(MAIL)).toBe(true);
    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({ from: { name: 'Resourceful Learning', address: 'forms@example.com' } }),
    );
    transport.mockRestore();
  });

  it('keeps only the mailbox from an address that already has a name', () => {
    expect(senderOf('forms <forms@example.com>')).toEqual({
      name: 'Resourceful Learning',
      address: 'forms@example.com',
    });
    expect(senderOf('  forms@example.com ').address).toBe('forms@example.com');
  });
});

describe('redact', () => {
  it('keeps the domain and drops the mailbox', () => {
    // Support needs to tell a whole domain failing from a typo; nobody needs a list of addresses
    // sitting in the log files.
    expect(redact('parent@school.org')).toBe('***@school.org');
    expect(redact('not-an-address')).toBe('(invalid address)');
    expect(redact('')).toBe('(invalid address)');
  });
});
