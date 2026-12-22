import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Repository } from 'typeorm';
import { Meeting } from '../meetings/meeting.entity';
import {
  matchParticipant,
  nameFromEmail,
  looksLikeEmail,
} from '../meetings/participants';
import { APPROVED_TASK_STATUSES, Task } from '../tasks/task.entity';
import { toView, type TaskView } from '../tasks/tasks.service';
import { User } from '../users/user.entity';
import { MailService, maskEmail } from './mail.service';
import { taskAssignedEmail } from './task-email';

// What the review page says about the emails (they are sent in the background, after the response)
export type NotifySummary = {
  // queued: emails are being sent · none: nobody to email · disabled: the user turned emails off
  // not_configured: no SMTP server in backend/.env
  status: 'queued' | 'none' | 'disabled' | 'not_configured';
  recipients: number; // distinct people who get an email
  missingEmail: string[]; // assignees with no email in the participants
};

type TaskWithMeeting = Task & { meeting: Meeting };

const missingEmailError = (name: string) =>
  `${name} has no email: add it in the meeting participants, then resend.`;

// The assignee's first name for "Hi <first name>": a name typed as an email gives its local part
function firstNameOf(name: string | null): string | null {
  const spoken = name && looksLikeEmail(name) ? nameFromEmail(name) : name;
  return spoken?.trim().split(/\s+/)[0] || null;
}

// The approved tasks' assignees get one email each (task by task), never twice (tasks.notifiedAt)
@Injectable()
export class TaskNotificationsService {
  private readonly logger = new Logger(TaskNotificationsService.name);

  constructor(
    private readonly config: ConfigService,
    private readonly mail: MailService,
    @InjectRepository(Task)
    private readonly tasksRepository: Repository<Task>,
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
  ) {}

  private tasksUrl(): string {
    const base = this.config
      .get<string>('FRONTEND_URL', 'http://localhost:3000')
      .replace(/\/+$/, '');
    return `${base}/tasks`;
  }

  private pendingTasks(
    meetingId: string,
    workspaceId: string,
  ): Promise<TaskWithMeeting[]> {
    return this.tasksRepository.find({
      where: {
        meetingId,
        workspaceId,
        status: In([...APPROVED_TASK_STATUSES]),
        notifiedAt: IsNull(),
      },
      relations: { meeting: true },
      order: { position: 'ASC' },
    }) as Promise<TaskWithMeeting[]>;
  }

  // Emails off (Settings of the approving project manager) or no SMTP server: nothing is sent
  private async blocked(
    userId: string,
  ): Promise<{ owner: User | null; status: NotifySummary['status'] | null }> {
    const owner = await this.usersRepository.findOneBy({ id: userId });
    if (owner && !owner.emailAssignees) return { owner, status: 'disabled' };
    if (!this.mail.isConfigured()) return { owner, status: 'not_configured' };
    return { owner, status: null };
  }

  // For the review response: who will be emailed, who has no email. Never throws.
  // workspaceId: the meeting's · userId: the project manager who approved (their email setting, their name)
  async prepare(
    meetingId: string,
    workspaceId: string,
    userId: string,
  ): Promise<NotifySummary> {
    const none: NotifySummary = {
      status: 'none',
      recipients: 0,
      missingEmail: [],
    };
    try {
      const { status } = await this.blocked(userId);
      if (status) return { ...none, status };
      const tasks = await this.pendingTasks(meetingId, workspaceId);
      const recipients = new Set(
        tasks
          .map((t) => t.assigneeEmail?.toLowerCase())
          .filter((email): email is string => Boolean(email)),
      );
      const missingEmail = [
        ...new Set(
          tasks
            .filter((t) => !t.assigneeEmail && t.assigneeName?.trim())
            .map((t) => t.assigneeName!.trim()),
        ),
      ];
      return {
        status: recipients.size > 0 ? 'queued' : 'none',
        recipients: recipients.size,
        missingEmail,
      };
    } catch (error) {
      this.logger.error(
        `Email summary of meeting ${meetingId} failed: ${(error as Error).message}`,
      );
      return none;
    }
  }

  // After the review (in the background, after the Trello cards: the email links the card). Never throws.
  async notifyMeeting(
    meetingId: string,
    workspaceId: string,
    userId: string,
  ): Promise<{ sent: number; failed: number }> {
    let sent = 0;
    let failed = 0;
    try {
      const { owner, status } = await this.blocked(userId);
      if (status || !owner) return { sent, failed };
      for (const task of await this.pendingTasks(meetingId, workspaceId)) {
        const recipient = this.recipientFor(task);
        if (!recipient) {
          // Shown on /tasks with "Resend email", once the email is added to the participants
          if (task.assigneeName?.trim() && !task.notifyError) {
            await this.tasksRepository.update(task.id, {
              notifyError: missingEmailError(task.assigneeName.trim()),
            });
          }
          continue;
        }
        const outcome = await this.notifyTask(task, owner, recipient);
        if (outcome === 'sent') sent++;
        if (outcome === 'failed') failed++;
      }
    } catch (error) {
      this.logger.error(
        `Emailing the assignees of meeting ${meetingId} failed: ${(error as Error).message}`,
      );
    }
    return { sent, failed };
  }

  // Who gets the email: the assignee's email in the meeting's CURRENT participants (edited after the
  // approval, e.g. to add a missing email), else the one saved on the task. Trimmed, lower case.
  private recipientFor(task: TaskWithMeeting): string | null {
    const participant = matchParticipant(
      task.assigneeName,
      task.meeting.participants ?? [],
    );
    const email = (participant?.email ?? task.assigneeEmail ?? '')
      .trim()
      .toLowerCase();
    return email || null;
  }

  // Claims the task (notifiedAt set only if still null: two runs never email twice), then sends.
  // On failure notifiedAt is cleared and the error stored. Never throws.
  private async notifyTask(
    task: TaskWithMeeting,
    owner: User,
    recipient: string,
  ): Promise<'sent' | 'failed' | 'skipped'> {
    const claimed = await this.tasksRepository.update(
      { id: task.id, notifiedAt: IsNull() },
      {
        notifiedAt: new Date(),
        notifyError: null,
        // The task keeps the address it was really sent to
        ...(recipient !== task.assigneeEmail
          ? { assigneeEmail: recipient }
          : {}),
      },
    );
    if (!claimed.affected) {
      this.logger.log(`Task email skipped (task ${task.id}): already sent`);
      return 'skipped';
    }

    const meeting = task.meeting;
    const participant = matchParticipant(
      task.assigneeName,
      meeting.participants ?? [],
    );
    try {
      const message = taskAssignedEmail({
        language: meeting.language === 'fr' ? 'fr' : 'en',
        firstName: firstNameOf(participant?.name ?? task.assigneeName),
        meetingTitle: meeting.title,
        meetingDate:
          meeting.meetingDate ?? meeting.startedAt ?? meeting.createdAt,
        taskTitle: task.title,
        taskDescription: task.description,
        dueDate: task.dueDate,
        assignedBy:
          [owner.firstName, owner.lastName].filter(Boolean).join(' ') ||
          owner.email,
        trelloCardUrl: task.trelloCardUrl,
        tasksUrl: this.tasksUrl(),
      });
      const sent = await this.mail.send({ to: recipient, ...message });
      this.logger.log(
        `Task email sent (task ${task.id}) to ${maskEmail(recipient)}: messageId=${sent.messageId} response="${sent.response}"`,
      );
      return 'sent';
    } catch (error) {
      const message = this.mail.describeError(error);
      this.logger.warn(
        `Task email FAILED (task ${task.id}) to ${maskEmail(recipient)}: ${message}`,
      );
      await this.tasksRepository.update(task.id, {
        notifiedAt: null,
        notifyError: message,
      });
      return 'failed';
    }
  }

  // POST /tasks/:id/notify: (re)send the email of one approved task, e.g. after a failure
  async resend(
    workspaceId: string,
    userId: string,
    taskId: string,
  ): Promise<TaskView> {
    const task = (await this.tasksRepository.findOne({
      where: { id: taskId, workspaceId },
      relations: { meeting: true },
    })) as TaskWithMeeting | null;
    if (!task) throw new NotFoundException('Task not found');
    if (!(APPROVED_TASK_STATUSES as readonly string[]).includes(task.status)) {
      throw new BadRequestException('Only approved tasks can be emailed.');
    }
    if (task.notifiedAt) {
      throw new ConflictException('The assignee was already emailed.');
    }

    // From the meeting's current participants: the email may have been added since the approval
    const recipient = this.recipientFor(task);
    if (!recipient) {
      throw new BadRequestException(
        task.assigneeName?.trim()
          ? missingEmailError(task.assigneeName.trim())
          : 'This task has no assignee to email.',
      );
    }

    if (!this.mail.isConfigured()) {
      throw new ServiceUnavailableException(
        'Emails are not configured on the server (SMTP).',
      );
    }
    const owner = await this.usersRepository.findOneByOrFail({ id: userId });
    await this.notifyTask(task, owner, recipient);

    const updated = await this.tasksRepository.findOneOrFail({
      where: { id: taskId },
      relations: { meeting: true },
    });
    return toView(updated);
  }
}
