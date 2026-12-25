import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport, type Transporter } from 'nodemailer';
import type SMTPTransport from 'nodemailer/lib/smtp-transport';

export type MailMessage = {
  to: string;
  subject: string;
  html: string;
  text: string;
};

export type MailSent = { messageId: string; response: string };

export type SmtpSettings = {
  options: SMTPTransport.Options;
  from: string;
  // Corrections made to the .env values (logged once, never with a secret)
  notes: string[];
};

const ADDRESS = /<\s*([^<>\s]+@[^<>\s]+)\s*>|^\s*([^<>\s]+@[^<>\s]+)\s*$/;

function addressOf(value: string): string | null {
  const match = ADDRESS.exec(value);
  return (match?.[1] ?? match?.[2] ?? null)?.toLowerCase() ?? null;
}

// The SMTP transport from backend/.env, shared by MailService and scripts/test-smtp.ts.
// null when SMTP_HOST or the sender is missing.
export function smtpSettings(
  get: (name: string) => string | undefined,
): SmtpSettings | null {
  const setting = (name: string) => (get(name) ?? '').trim();
  const host = setting('SMTP_HOST');
  const user = setting('SMTP_USER');
  let pass = get('SMTP_PASS') ?? '';
  let from = setting('MAIL_FROM') || user;
  if (!host || !from) return null;

  const notes: string[] = [];
  const gmail = /(^|\.)gmail\.com$|(^|\.)googlemail\.com$/i.test(host);
  // A Google app password is shown as "abcd efgh ijkl mnop": the spaces are not part of it
  if (gmail && /\s/.test(pass)) {
    pass = pass.replace(/\s+/g, '');
    notes.push('SMTP_PASS: spaces removed (Google app password).');
  }
  // Gmail only sends from the account that logs in: another address is rewritten or refused
  const fromAddress = addressOf(from);
  if (gmail && user && fromAddress !== user.toLowerCase()) {
    const name =
      from.replace(ADDRESS, '').replace(/["']/g, '').trim() || 'MeetMind';
    from = `"${name}" <${user}>`;
    notes.push(
      'MAIL_FROM: its address differs from SMTP_USER, the SMTP_USER address is used (Gmail).',
    );
  }

  const port = Number(setting('SMTP_PORT')) || 587;
  return {
    from,
    notes,
    options: {
      host,
      port,
      // 465: TLS from the start · 587: plain, then STARTTLS (required: never send the login unencrypted)
      secure: port === 465,
      requireTLS: port !== 465,
      auth: user ? { user, pass } : undefined,
      connectionTimeout: 15_000,
      greetingTimeout: 15_000,
      socketTimeout: 30_000,
    },
  };
}

// Sends emails through the SMTP server of backend/.env (SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM).
// The credentials are never logged.
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private transporter: Transporter | null = null;
  private settings: SmtpSettings | null | undefined;
  private warned = false;

  constructor(private readonly config: ConfigService) {}

  private current(): SmtpSettings | null {
    if (this.settings === undefined) {
      this.settings = smtpSettings((name) => this.config.get<string>(name));
      for (const note of this.settings?.notes ?? []) this.logger.warn(note);
    }
    return this.settings;
  }

  // SMTP_HOST and a sender (MAIL_FROM, else SMTP_USER) are required
  isConfigured(): boolean {
    const configured = this.current() !== null;
    if (!configured && !this.warned) {
      this.warned = true;
      this.logger.warn(
        'SMTP is not configured (SMTP_HOST, MAIL_FROM): emails are not sent.',
      );
    }
    return configured;
  }

  private transport(settings: SmtpSettings): Transporter {
    this.transporter ??= createTransport(settings.options);
    return this.transporter;
  }

  // The SMTP answer of a failed send, the password masked
  describeError(error: unknown): string {
    const auth = this.current()?.options.auth as { pass?: unknown } | undefined;
    const pass = auth?.pass;
    return describeMailError(error, [
      this.config.get<string>('SMTP_PASS') ?? '',
      typeof pass === 'string' ? pass : '',
    ]);
  }

  // Throws when the server refuses the message (the caller stores the error)
  async send(message: MailMessage): Promise<MailSent> {
    const settings = this.current();
    if (!settings) throw new Error('SMTP is not configured.');
    const info = (await this.transport(settings).sendMail({
      from: settings.from,
      ...message,
    })) as SMTPTransport.SentMessageInfo;
    // A server can accept the connection but refuse every recipient
    if (info.rejected?.length && !info.accepted?.length) {
      throw Object.assign(new Error('The recipient address was refused.'), {
        code: 'EENVELOPE',
        response: info.response,
      });
    }
    return { messageId: info.messageId, response: info.response };
  }
}

// "saoussen@example.com" → "sa***@example.com": logs never show a full address
export function maskEmail(value: string): string {
  return value.replace(
    /([^\s@<>"',]{1,2})[^\s@<>"',]*@/g,
    (_match, start: string) => `${start}***@`,
  );
}

type SmtpError = {
  code?: unknown;
  responseCode?: unknown;
  response?: unknown;
  command?: unknown;
};

const HINTS: Record<string, string> = {
  EAUTH:
    'The SMTP server refused the login (check SMTP_USER / SMTP_PASS: for Gmail, an app password).',
  ECONNECTION: 'The SMTP server could not be reached.',
  ETIMEDOUT: 'The SMTP server did not answer in time.',
  EDNS: 'The SMTP host was not found.',
  ESOCKET: 'The connection to the SMTP server failed.',
  EENVELOPE: 'The recipient address was refused.',
  EMESSAGE: 'The SMTP server refused the message.',
};

// The SMTP answer itself ("550 5.1.1 … does not exist"), so the cause shows on /tasks.
// Server answers do not contain the password; it is masked anyway if it ever appears.
function describeMailError(error: unknown, secrets: string[] = []): string {
  const e = (error ?? {}) as SmtpError;
  const code = typeof e.code === 'string' ? e.code : null;
  const responseCode =
    typeof e.responseCode === 'number' ? e.responseCode : null;
  const answer =
    typeof e.response === 'string' && e.response.trim()
      ? e.response
      : error instanceof Error
        ? error.message
        : String(error);

  let detail = answer.replace(/\s+/g, ' ').trim();
  for (const secret of secrets.filter((s) => s.length >= 4)) {
    detail = detail.split(secret).join('***');
  }
  // nodemailer 11 refuses a malformed sender itself, before connecting: 'Invalid sender "…"'
  const invalidSender = detail.startsWith('Invalid sender ');
  if (invalidSender) detail = maskEmail(detail);
  const senderRefused =
    code === 'EENVELOPE' && (invalidSender || e.command === 'MAIL FROM');
  const hint = senderRefused
    ? 'The sender address was refused (check MAIL_FROM).'
    : code
      ? HINTS[code]
      : undefined;
  const parts = [
    hint ?? 'The email could not be sent.',
    [code, responseCode].filter(Boolean).join(' '),
    detail,
  ].filter(Boolean);
  return parts.join(' — ').slice(0, 500);
}
