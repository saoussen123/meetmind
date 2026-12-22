import { ConflictException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { IsNull } from 'typeorm';
import { Meeting } from '../meetings/meeting.entity';
import { Task } from '../tasks/task.entity';
import { User } from '../users/user.entity';
import { MailService, maskEmail, smtpSettings } from './mail.service';
import { formatDueDate, taskAssignedEmail } from './task-email';
import { TaskNotificationsService } from './task-notifications.service';

// nodemailer is never really called: sendMail is a mock
const sendMail = jest.fn();
jest.mock('nodemailer', () => ({
  createTransport: jest.fn(() => ({ sendMail })),
}));

describe('TaskNotificationsService', () => {
  let service: TaskNotificationsService;

  const ME = 'user-me';
  const WS = 'workspace-a';
  const MEETING_ID = 'meeting-1';
  const SMTP = {
    SMTP_HOST: 'smtp.example.com',
    SMTP_PORT: '587',
    SMTP_USER: 'mailer',
    SMTP_PASS: 'secret-pass',
    MAIL_FROM: 'MeetMind <noreply@example.com>',
    FRONTEND_URL: 'http://localhost:3000',
  };
  let env: Record<string, string | undefined>;

  const owner = (overrides: Partial<User> = {}) =>
    ({
      id: ME,
      email: 'saoussen@example.com',
      firstName: 'Saoussen',
      lastName: 'Mraihi',
      emailAssignees: true,
      ...overrides,
    }) as User;

  const meeting = (overrides: Partial<Meeting> = {}) =>
    ({
      id: MEETING_ID,
      title: 'Weekly sync',
      language: 'en',
      meetingDate: '2026-12-21',
      startedAt: null,
      createdAt: new Date('2026-12-21T08:00:00Z'),
      participants: [{ name: 'Feriel Aouida', email: 'feriel@example.com' }],
      ...overrides,
    }) as Meeting;

  const task = (overrides: Partial<Task> = {}) =>
    ({
      id: 'task-1',
      meetingId: MEETING_ID,
      meeting: meeting(),
      position: 0,
      title: 'Write the Readme',
      description: 'Setup and run steps',
      assigneeName: 'Feriel',
      assigneeEmail: 'feriel@example.com',
      dueDate: '2026-12-28',
      status: 'todo',
      trelloCardUrl: 'https://trello.com/c/abc',
      notifiedAt: null,
      notifyError: null,
      ...overrides,
    }) as Task;

  const tasksRepository = {
    find: jest.fn(),
    findOne: jest.fn(),
    findOneOrFail: jest.fn(),
    update: jest.fn(),
  };
  const usersRepository = {
    findOneBy: jest.fn(),
    findOneByOrFail: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    env = { ...SMTP };
    sendMail.mockResolvedValue({
      messageId: '<m-1@example.com>',
      accepted: ['feriel@example.com'],
      rejected: [],
      response: '250 2.0.0 OK',
    });
    usersRepository.findOneBy.mockResolvedValue(owner());
    usersRepository.findOneByOrFail.mockResolvedValue(owner());
    tasksRepository.find.mockResolvedValue([task()]);
    // The claim succeeds (notifiedAt was null)
    tasksRepository.update.mockResolvedValue({ affected: 1 });

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TaskNotificationsService,
        MailService,
        {
          provide: ConfigService,
          useValue: {
            get: (key: string, fallback?: string) => env[key] ?? fallback,
          },
        },
        { provide: getRepositoryToken(Task), useValue: tasksRepository },
        { provide: getRepositoryToken(User), useValue: usersRepository },
      ],
    }).compile();

    service = module.get(TaskNotificationsService);
  });

  describe('notifyMeeting', () => {
    it('emails the assignee once, with the Trello card and the MeetMind link', async () => {
      await expect(service.notifyMeeting(MEETING_ID, WS, ME)).resolves.toEqual({
        sent: 1,
        failed: 0,
      });

      // Only the tasks never emailed are picked
      expect(tasksRepository.find).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ notifiedAt: IsNull() }),
        }),
      );
      // Claimed only if still not emailed
      expect(tasksRepository.update).toHaveBeenCalledWith(
        { id: 'task-1', notifiedAt: IsNull() },
        { notifiedAt: expect.any(Date), notifyError: null },
      );
      expect(sendMail).toHaveBeenCalledTimes(1);
      const mail = sendMail.mock.calls[0][0];
      expect(mail).toMatchObject({
        from: SMTP.MAIL_FROM,
        to: 'feriel@example.com',
        subject: 'New task for you: Write the Readme',
      });
      expect(mail.text).toContain('Hi Feriel,');
      expect(mail.text).toContain(
        'a new task was assigned to you during the meeting "Weekly sync" (Dec 21, 2026).',
      );
      expect(mail.text).toContain('Due date: Mon, Dec 28, 2026');
      expect(mail.text).toContain('Assigned by Saoussen Mraihi');
      expect(mail.html).toContain('href="https://trello.com/c/abc"');
      expect(mail.html).toContain('View in Trello');
      expect(mail.html).toContain('href="http://localhost:3000/tasks"');
      expect(mail.html).toContain('#5B3FB0');
    });

    it('never emails a task twice (already claimed by another run)', async () => {
      tasksRepository.update.mockResolvedValue({ affected: 0 });

      await expect(service.notifyMeeting(MEETING_ID, WS, ME)).resolves.toEqual({
        sent: 0,
        failed: 0,
      });
      expect(sendMail).not.toHaveBeenCalled();
    });

    it('skips everything when SMTP is not configured', async () => {
      env.SMTP_HOST = undefined;

      await service.notifyMeeting(MEETING_ID, WS, ME);

      expect(tasksRepository.find).not.toHaveBeenCalled();
      expect(sendMail).not.toHaveBeenCalled();
      await expect(service.prepare(MEETING_ID, WS, ME)).resolves.toMatchObject({
        status: 'not_configured',
      });
    });

    it('skips everything when the user turned the emails off', async () => {
      usersRepository.findOneBy.mockResolvedValue(
        owner({ emailAssignees: false }),
      );

      await service.notifyMeeting(MEETING_ID, WS, ME);

      expect(sendMail).not.toHaveBeenCalled();
      await expect(service.prepare(MEETING_ID, WS, ME)).resolves.toMatchObject({
        status: 'disabled',
      });
    });

    it('stores the error and releases the task when sending throws, never throws itself', async () => {
      sendMail.mockRejectedValue(
        Object.assign(new Error('Invalid login: 535 secret-pass'), {
          code: 'EAUTH',
        }),
      );

      await expect(service.notifyMeeting(MEETING_ID, WS, ME)).resolves.toEqual({
        sent: 0,
        failed: 1,
      });
      const stored = tasksRepository.update.mock.calls.at(-1)!;
      expect(stored[0]).toBe('task-1');
      expect(stored[1]).toEqual({
        notifiedAt: null,
        notifyError: expect.stringContaining('refused the login'),
      });
      expect(stored[1].notifyError).toContain('EAUTH');
      // The password never ends up in the stored error
      expect(JSON.stringify(stored)).not.toContain('secret-pass');
    });

    it('stores the exact SMTP answer of a refused recipient', async () => {
      sendMail.mockRejectedValue(
        Object.assign(
          new Error("Can't send mail - all recipients were rejected"),
          {
            code: 'EENVELOPE',
            responseCode: 550,
            response:
              '550 5.1.1 The email account that you tried to reach does not exist.',
          },
        ),
      );

      await service.notifyMeeting(MEETING_ID, WS, ME);

      expect(tasksRepository.update.mock.calls.at(-1)![1]).toEqual({
        notifiedAt: null,
        notifyError:
          'The recipient address was refused. — EENVELOPE 550 — 550 5.1.1 The email account that you tried to reach does not exist.',
      });
    });

    it('treats a message whose every recipient was rejected as failed', async () => {
      sendMail.mockResolvedValue({
        messageId: '<m-2>',
        accepted: [],
        rejected: ['feriel@example.com'],
        response: '550 rejected',
      });

      await expect(service.notifyMeeting(MEETING_ID, WS, ME)).resolves.toEqual({
        sent: 0,
        failed: 1,
      });
    });

    it("uses the meeting's current participant email (trimmed, lower case), not a stale copy", async () => {
      tasksRepository.find.mockResolvedValue([
        task({
          assigneeEmail: 'old@example.com',
          meeting: meeting({
            participants: [
              { name: 'Feriel', email: '  Feriel.New@example.com ' },
            ],
          }),
        }),
      ]);

      await service.notifyMeeting(MEETING_ID, WS, ME);

      expect(sendMail).toHaveBeenCalledWith(
        expect.objectContaining({ to: 'feriel.new@example.com' }),
      );
      // The task records the address it was really sent to
      expect(tasksRepository.update).toHaveBeenCalledWith(
        { id: 'task-1', notifiedAt: IsNull() },
        expect.objectContaining({ assigneeEmail: 'feriel.new@example.com' }),
      );
    });

    it('marks an assignee without email, and sends nothing to them', async () => {
      tasksRepository.find.mockResolvedValue([
        task({
          assigneeName: 'Elena',
          assigneeEmail: null,
          meeting: meeting(),
        }),
      ]);

      await service.notifyMeeting(MEETING_ID, WS, ME);

      expect(sendMail).not.toHaveBeenCalled();
      expect(tasksRepository.update).toHaveBeenCalledWith('task-1', {
        notifyError: expect.stringContaining('Elena has no email'),
      });
    });

    it('writes in French for a French meeting', async () => {
      tasksRepository.find.mockResolvedValue([
        task({ meeting: meeting({ language: 'fr', title: 'Point hebdo' }) }),
      ]);

      await service.notifyMeeting(MEETING_ID, WS, ME);

      const mail = sendMail.mock.calls[0][0];
      expect(mail.subject).toBe('Nouvelle tâche pour vous : Write the Readme');
      expect(mail.text).toContain('Bonjour Feriel,');
      expect(mail.text).toContain('lors de la réunion « Point hebdo »');
      expect(mail.text).toContain('Attribuée par Saoussen Mraihi');
      expect(mail.html).toContain('Voir dans Trello');
      expect(mail.html).toContain('lang="fr"');
    });
  });

  describe('prepare', () => {
    it('counts the people to email and lists the assignees without email', async () => {
      tasksRepository.find.mockResolvedValue([
        task(),
        task({ id: 'task-2', assigneeEmail: 'FERIEL@example.com' }),
        task({ id: 'task-3', assigneeName: 'Elena', assigneeEmail: null }),
        task({ id: 'task-4', assigneeName: null, assigneeEmail: null }),
      ]);

      await expect(service.prepare(MEETING_ID, WS, ME)).resolves.toEqual({
        status: 'queued',
        recipients: 1,
        missingEmail: ['Elena'],
      });
    });
  });

  describe('resend (POST /tasks/:id/notify)', () => {
    beforeEach(() => {
      tasksRepository.findOneOrFail.mockResolvedValue(task());
    });

    it('refuses a task already emailed', async () => {
      tasksRepository.findOne.mockResolvedValue(
        task({ notifiedAt: new Date() }),
      );

      await expect(service.resend(WS, ME, 'task-1')).rejects.toThrow(
        ConflictException,
      );
      expect(sendMail).not.toHaveBeenCalled();
    });

    it('only looks in the current user meetings', async () => {
      tasksRepository.findOne.mockResolvedValue(null);

      await expect(service.resend(WS, ME, 'task-1')).rejects.toThrow(
        'Task not found',
      );
      expect(tasksRepository.findOne).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'task-1', workspaceId: WS },
        }),
      );
    });

    it('finds the email added to the participants since the approval', async () => {
      tasksRepository.findOne.mockResolvedValue(
        task({ assigneeEmail: null, notifyError: 'Feriel has no email' }),
      );

      await service.resend(WS, ME, 'task-1');

      expect(tasksRepository.update).toHaveBeenCalledWith(
        { id: 'task-1', notifiedAt: IsNull() },
        {
          notifiedAt: expect.any(Date),
          notifyError: null,
          assigneeEmail: 'feriel@example.com',
        },
      );
      expect(sendMail).toHaveBeenCalledWith(
        expect.objectContaining({ to: 'feriel@example.com' }),
      );
    });
  });
});

describe('maskEmail', () => {
  it('hides addresses in log lines', () => {
    expect(maskEmail('to saoussen@example.com: ok')).toBe(
      'to sa***@example.com: ok',
    );
    expect(maskEmail('"MeetMind" <me@example.com>')).toBe(
      '"MeetMind" <me***@example.com>',
    );
  });
});

describe('smtpSettings', () => {
  const settings = (env: Record<string, string>) =>
    smtpSettings((name) => env[name]);

  it('587: STARTTLS required; 465: TLS from the start', () => {
    const base = { SMTP_HOST: 'smtp.example.com', MAIL_FROM: 'a@example.com' };
    expect(settings({ ...base, SMTP_PORT: '587' })!.options).toMatchObject({
      port: 587,
      secure: false,
      requireTLS: true,
    });
    expect(settings({ ...base, SMTP_PORT: '465' })!.options).toMatchObject({
      port: 465,
      secure: true,
      requireTLS: false,
    });
  });

  it('Gmail: removes the spaces of an app password and sends from SMTP_USER', () => {
    const result = settings({
      SMTP_HOST: 'smtp.gmail.com',
      SMTP_PORT: '587',
      SMTP_USER: 'me@example.com',
      SMTP_PASS: 'abcd efgh ijkl mnop',
      MAIL_FROM: 'MeetMind <you@example.com>',
    })!;
    expect(result.options.auth).toEqual({
      user: 'me@example.com',
      pass: 'abcdefghijklmnop',
    });
    expect(result.from).toBe('"MeetMind" <me@example.com>');
    expect(result.notes).toHaveLength(2);
    // The notes never contain the password
    expect(result.notes.join(' ')).not.toContain('abcd');
  });

  it('keeps a matching MAIL_FROM, and is null without a host', () => {
    expect(
      settings({
        SMTP_HOST: 'smtp.gmail.com',
        SMTP_USER: 'me@example.com',
        MAIL_FROM: 'MeetMind <Me@example.com>',
      })!.from,
    ).toBe('MeetMind <Me@example.com>');
    expect(settings({ MAIL_FROM: 'a@example.com' })).toBeNull();
  });
});

describe('task email', () => {
  it('formats the due date, or says there is none', () => {
    expect(formatDueDate('2026-12-28', 'en')).toBe('Mon, Dec 28, 2026');
    expect(formatDueDate(null, 'en')).toBe('No due date');
    expect(formatDueDate(null, 'fr')).toBe('Aucune échéance');
  });

  it('escapes the HTML and leaves out the Trello button without a card', () => {
    const { html, text } = taskAssignedEmail({
      language: 'en',
      firstName: null,
      meetingTitle: '<b>Sync</b>',
      meetingDate: '2026-12-21',
      taskTitle: 'Fix <script>',
      taskDescription: null,
      dueDate: null,
      assignedBy: 'Saoussen',
      trelloCardUrl: null,
      tasksUrl: 'http://localhost:3000/tasks',
    });
    expect(html).toContain('Fix &lt;script&gt;');
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('View in Trello');
    expect(text).toContain('Hi,');
    expect(text).toContain('No due date');
    expect(text).toContain(
      'You received this because you were a participant in a MeetMind meeting.',
    );
  });
});
