// Checks the SMTP settings of backend/.env alone (no Nest, no database): verify(), then a test email to SMTP_USER.
// Usage (from backend/): npx ts-node -T scripts/test-smtp.ts [recipient]
// Never prints SMTP_PASS.
import { existsSync } from 'fs';
import { join } from 'path';
import { createTransport } from 'nodemailer';
import {
  describeMailError,
  maskEmail,
  smtpSettings,
} from '../src/modules/mail/mail.service';

const envFile = join(__dirname, '..', '.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);

async function main(): Promise<number> {
  const settings = smtpSettings((name) => process.env[name]);
  if (!settings) {
    console.error(
      'SMTP is not configured: set SMTP_HOST and MAIL_FROM in backend/.env',
    );
    return 1;
  }
  const { host, port, secure, requireTLS, auth } = settings.options;
  const to = process.argv[2] ?? auth?.user;
  console.log(
    `SMTP ${String(host)}:${String(port)} secure=${String(secure)} requireTLS=${String(requireTLS)} user=${auth?.user ? 'set' : 'none'} from=${maskEmail(settings.from)}`,
  );
  settings.notes.forEach((note) => console.log(`note: ${note}`));
  if (!to) {
    console.error('No recipient: pass one, or set SMTP_USER.');
    return 1;
  }

  const transporter = createTransport(settings.options);
  const secrets = [process.env.SMTP_PASS ?? '', auth?.pass ?? ''].filter(
    Boolean,
  );
  try {
    await transporter.verify();
    console.log('verify: OK (connected, TLS, login accepted)');
    const info = await transporter.sendMail({
      from: settings.from,
      to,
      subject: 'MeetMind SMTP test',
      text: 'If you read this, MeetMind can send emails.',
    });
    console.log(
      `sent: messageId=${maskEmail(info.messageId)} accepted=${maskEmail(JSON.stringify(info.accepted))} rejected=${maskEmail(JSON.stringify(info.rejected))} response="${info.response}"`,
    );
    return 0;
  } catch (error) {
    const e = error as {
      code?: string;
      responseCode?: number;
      command?: string;
    };
    console.error(
      `failed: code=${e.code ?? '-'} responseCode=${e.responseCode ?? '-'} command=${e.command ?? '-'}`,
    );
    console.error(describeMailError(error, secrets));
    return 1;
  } finally {
    transporter.close();
  }
}

void main().then((code) => process.exit(code));
