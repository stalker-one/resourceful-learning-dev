/**
 * Outbound email (#636).
 *
 * One job: put a message on an SMTP server, or say plainly that it did not. The rule the rest of
 * the codebase depends on is that **nothing ever pretends to have sent**. A 202 for a mail that
 * could not leave the building is how a "verified" count stops meaning anything, so a disabled or
 * misconfigured mailer answers `false` and writes a line in the log rather than failing quietly.
 *
 * Deliberately thin: no templating engine, no queue, no retries. A verification link is one short
 * message whose whole value is arriving promptly; the moment there is a second kind of mail worth
 * batching, that is the moment to add a queue, not before.
 */

import nodemailer, { type Transporter } from 'nodemailer';
import { logger } from '../logger/index.js';

export type MailerConfig = {
  enabled: boolean;
  host: string;
  port: number;
  user: string;
  password: string;
  from: string;
};

export type Mail = {
  to: string;
  subject: string;
  /** Plain text is required: a mail with only HTML is a mail some clients show as nothing. */
  text: string;
  html?: string;
};

export type Mailer = {
  /** True when the message was handed to the SMTP server. Never throws. */
  send: (mail: Mail) => Promise<boolean>;
  /** Whether this mailer can send at all, for routes that must refuse rather than lie. */
  readonly enabled: boolean;
};

/** A mailer that sends nothing and is honest about it. */
function disabledMailer(reason: string): Mailer {
  return {
    enabled: false,
    async send(mail) {
      logger.warn({ to: redact(mail.to), subject: mail.subject, reason }, 'email not sent');
      return false;
    },
  };
}

/**
 * An address reduced to something safe to log.
 *
 * Support needs to tell one failure from another; nobody needs a list of customer addresses
 * sitting in the log files. The domain is kept because a whole domain failing is the useful
 * pattern — a typo'd mailbox is not.
 */
export function redact(email: string): string {
  const at = String(email ?? '').lastIndexOf('@');
  if (at < 1) return '(invalid address)';
  return `***@${email.slice(at + 1)}`;
}

/** The name people see in their inbox, on every email we send. */
export const SENDER_NAME = 'Resourceful Learning';

/**
 * Our name on the mailbox's address.
 *
 * `EMAIL_FROM` is the bare mailbox because the server has to send as the address it signs in as
 * (#871), and an inbox shows a sender with no name as the part before the `@`: "forms" (#1088).
 * An address written as `Name <mailbox>` is reduced to the mailbox first, so one setting on the
 * server cannot put a different name on our mail.
 */
export function senderOf(from: string): { name: string; address: string } {
  const value = String(from ?? '').trim();
  const address = /<([^<>]+)>\s*$/.exec(value)?.[1]?.trim() ?? value;
  return { name: SENDER_NAME, address };
}

export function createMailer(config: MailerConfig): Mailer {
  if (!config.enabled) return disabledMailer('EMAIL_ENABLED is false');
  if (!config.host || !config.from) {
    // Switched on but not told where to send: louder than disabled, because somebody meant this
    // to work and it does not.
    logger.error('EMAIL_ENABLED is true but SMTP_HOST or EMAIL_FROM is unset: no mail will be sent');
    return disabledMailer('SMTP_HOST or EMAIL_FROM is unset');
  }

  let transport: Transporter;
  try {
    transport = nodemailer.createTransport({
      host: config.host,
      port: config.port,
      // 465 is implicit TLS, which is what the company mailbox on mail.resourcefullearning.co.uk
      // wants (#871); 587 starts plain and upgrades with STARTTLS. Getting this backwards is a
      // connection that hangs rather than one that fails, so it is derived from the port here
      // instead of being a separate setting somebody can disagree with.
      secure: config.port === 465,
      ...(config.user ? { auth: { user: config.user, pass: config.password } } : {}),
    });
  } catch (err) {
    logger.error(
      { reason: err instanceof Error ? err.message : String(err) },
      'could not build the mail transport',
    );
    return disabledMailer('the transport could not be built');
  }

  return {
    enabled: true,
    async send(mail) {
      try {
        await transport.sendMail({
          from: senderOf(config.from),
          to: mail.to,
          subject: mail.subject,
          text: mail.text,
          ...(mail.html ? { html: mail.html } : {}),
        });
        logger.info({ to: redact(mail.to), subject: mail.subject }, 'email sent');
        return true;
      } catch (err) {
        // A failed send must not take the request down with it. The caller decides what to tell
        // the customer; this only has to be truthful about what happened.
        logger.error(
          { to: redact(mail.to), subject: mail.subject, reason: err instanceof Error ? err.message : String(err) },
          'email failed to send',
        );
        return false;
      }
    },
  };
}
