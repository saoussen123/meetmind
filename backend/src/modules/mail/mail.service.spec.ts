import { ConfigService } from '@nestjs/config';
import { MailService } from './mail.service';

// The real nodemailer, not a mock: it checks the addresses before opening any connection,
// so nothing is ever sent (the .invalid host does not exist anyway)
describe('MailService addresses (nodemailer 11)', () => {
  const service = (from: string) => {
    const env: Record<string, string> = {
      SMTP_HOST: 'smtp.invalid',
      SMTP_USER: 'robot',
      SMTP_PASS: 'secret-pass',
      MAIL_FROM: from,
    };
    return new MailService({
      get: (name: string) => env[name],
    } as unknown as ConfigService);
  };
  const failure = async (mail: MailService, to: string) => {
    const error: unknown = await mail
      .send({ to, subject: 's', html: '<p>h</p>', text: 't' })
      .then(
        () => null,
        (e: unknown) => e,
      );
    expect(error).toMatchObject({ code: 'EENVELOPE' });
    return mail.describeError(error);
  };

  it('a malformed MAIL_FROM is refused, and the message names it', async () => {
    const message = await failure(
      service('noreply@example.com MeetMind'),
      'mia@example.com',
    );
    expect(message).toContain('check MAIL_FROM');
    expect(message).not.toContain('noreply@example.com'); // masked
  });

  it('a malformed recipient is refused, without repeating its address', async () => {
    const message = await failure(
      service('"MeetMind" <noreply@example.com>'),
      'mia@example.com Mia',
    );
    expect(message).toContain('The recipient address was refused.');
    expect(message).not.toContain('mia@example.com');
  });
});
