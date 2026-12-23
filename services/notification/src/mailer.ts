import nodemailer, { type Transporter } from 'nodemailer';
import { createLogger, env } from '@gallery/common';

const log = createLogger('mailer');

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

/**
 * E-mail port of the notification component. `console` keeps the demo
 * dependency-free; `smtp` points at MailHog in docker compose.
 */
export interface EmailPort {
  readonly driver: 'console' | 'smtp';
  send(message: EmailMessage): Promise<void>;
}

class ConsoleEmailAdapter implements EmailPort {
  readonly driver = 'console' as const;

  async send(message: EmailMessage): Promise<void> {
    log.info('email_sent_console', { to: message.to, subject: message.subject });
    console.log(`\n--- MAIL (console adapter) ---------------------------------\nTo: ${message.to}\nSubject: ${message.subject}\n\n${message.text}\n-----------------------------------------------------------\n`);
  }
}

class SmtpEmailAdapter implements EmailPort {
  readonly driver = 'smtp' as const;
  private transporter: Transporter | null = null;

  private get client(): Transporter {
    this.transporter ??= nodemailer.createTransport(env.mail.smtpUrl);
    return this.transporter;
  }

  async send(message: EmailMessage): Promise<void> {
    try {
      await this.client.sendMail({
        from: env.mail.from,
        to: message.to,
        subject: message.subject,
        text: message.text,
        html: message.html,
      });
      log.info('email_sent_smtp', { to: message.to, subject: message.subject });
    } catch (error) {
      // A mail failure must not fail the event: the in-app notification is the
      // durable record, e-mail is best-effort.
      log.error('email_failed', {
        to: message.to,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
}

let singleton: EmailPort | null = null;

export function getEmailAdapter(): EmailPort {
  if (singleton) return singleton;
  singleton = env.mail.transport === 'smtp' ? new SmtpEmailAdapter() : new ConsoleEmailAdapter();
  return singleton;
}
