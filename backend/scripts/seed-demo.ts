/*
 * npm run seed:demo: the data of the final presentation, in the database of backend/.env.
 *
 * Can be run again at any time (e.g. after a rehearsal): it deletes and recreates ONLY the workspace
 * DEMO_WORKSPACE_ID (its meetings, tasks and notifications go with it) and creates or resets the 4 demo
 * users. Optional variables: DEMO_PASSWORD, DEMO_INBOX (see .env.example). No email is sent and no Trello card is created.
 */
import * as bcrypt from 'bcrypt';
import { spawnSync } from 'child_process';
import { isEmail } from 'class-validator';
import { existsSync } from 'fs';
import { join } from 'path';
import type { EntityManager } from 'typeorm';
import { DEFAULT_TIMEZONE, localDay } from '../src/common/dates';
// Also loads backend/.env
import dataSource from '../src/config/data-source';
import { Decision } from '../src/modules/extraction/decision.entity';
import { Meeting } from '../src/modules/meetings/meeting.entity';
import { TranscriptSegment } from '../src/modules/meetings/transcript-segment.entity';
import { Notification } from '../src/modules/notifications/notification.entity';
import { Task } from '../src/modules/tasks/task.entity';
import { User } from '../src/modules/users/user.entity';
import { ROLE_LABELS } from '../src/modules/workspaces/roles';
import { WorkspaceMember } from '../src/modules/workspaces/workspace-member.entity';
import { Workspace } from '../src/modules/workspaces/workspace.entity';
import {
  type DemoMeeting,
  type DemoUser,
  type DemoUserKey,
  demoMeetings,
  demoUsers,
} from './demo-data';

// Fixed ids: the workspace is recognised by its id, never by its name (another user may have a
// "MeetMind Demo" too), and the links stay valid after a new seed
const DEMO_WORKSPACE_ID = 'd3300000-0000-4000-8000-000000000001';
const WORKSPACE_NAME = 'MeetMind Demo';
const meetingId = (index: number) =>
  `d3300000-0000-4000-8000-0000000001${String(index + 1).padStart(2, '0')}`;

const AI_SERVICE_DIR = join(__dirname, '..', '..', 'ai-service');

type Users = Record<DemoUserKey, User>;

// The mailbox of the live demo (backend/.env), null when it is not set
function demoInbox(): string | null {
  const inbox = process.env.DEMO_INBOX?.trim().toLowerCase();
  if (!inbox) return null;
  if (!isEmail(inbox)) {
    throw new Error('DEMO_INBOX is not a valid email address.');
  }
  return inbox;
}

async function saveUsers(
  manager: EntityManager,
  accounts: DemoUser[],
  password: string,
): Promise<Users> {
  const hash = await bcrypt.hash(password, 10);
  const users = {} as Users;
  for (const account of accounts) {
    const { key, id, email, firstName, lastName, jobTitle } = account;
    const values = { email, firstName, lastName, jobTitle, password: hash };
    // The account with this email, else the demo account under its previous email
    const existing =
      (await manager.findOneBy(User, { email })) ??
      (await manager.findOneBy(User, { id }));
    // No personal workspace here (AuthService creates it on a real sign-up)
    if (existing) await manager.update(User, existing.id, values);
    else await manager.insert(User, { id, ...values });
    users[key] = await manager.findOneByOrFail(User, { email });
  }
  return users;
}

async function saveMeeting(
  manager: EntityManager,
  users: Users,
  meeting: DemoMeeting,
  id: string,
): Promise<TranscriptSegment[]> {
  for (const { sourceQuote } of [...meeting.tasks, ...meeting.decisions]) {
    if (!meeting.transcript.some((line) => line.text.includes(sourceQuote))) {
      throw new Error(`Quote not in "${meeting.title}": ${sourceQuote}`);
    }
  }

  // About 2.5 words a second, and a short pause between two turns
  let clock = 1;
  const segments = meeting.transcript.map(({ speaker, text }) => {
    const startTime = clock;
    const endTime = startTime + text.split(' ').length / 2.5;
    clock = endTime + 0.8;
    return manager.create(TranscriptSegment, {
      meetingId: id,
      speaker,
      text,
      startTime: Number(startTime.toFixed(2)),
      endTime: Number(endTime.toFixed(2)),
    });
  });
  const durationSeconds = Math.round(clock);
  const endedAt = new Date(
    meeting.startedAt.getTime() + durationSeconds * 1000,
  );
  const reviewed = meeting.status === 'done';

  await manager.insert(Meeting, {
    id,
    title: meeting.title,
    status: meeting.status,
    language: meeting.language,
    meetingDate: localDay(meeting.startedAt),
    participants: Object.values(users).map((user) => ({
      name: fullName(user),
      email: user.email,
    })),
    summary: meeting.summary,
    startedAt: meeting.startedAt,
    endedAt,
    durationSeconds,
    workspaceId: DEMO_WORKSPACE_ID,
    createdById: users.pm.id,
    createdAt: meeting.startedAt,
    updatedAt: endedAt,
  });
  await manager.insert(TranscriptSegment, segments);
  await manager.insert(
    Decision,
    meeting.decisions.map((decision, position) => ({
      ...decision,
      meetingId: id,
      position,
    })),
  );
  await manager.insert(
    Task,
    meeting.tasks.map(({ assignee, ...task }, position) => ({
      ...task,
      meetingId: id,
      workspaceId: DEMO_WORKSPACE_ID,
      position,
      // Like the app: a proposal only has the name, the approval links the email and the member
      assigneeName: fullName(users[assignee]),
      assigneeEmail: reviewed ? users[assignee].email : null,
      assigneeUserId: reviewed ? users[assignee].id : null,
      createdAt: endedAt,
    })),
  );

  // The bell, with the texts of NotificationsService. Only the latest events are unread.
  const day = 24 * 60 * 60 * 1000;
  const readAt = Date.now() - endedAt.getTime() > 7 * day ? new Date() : null;
  await manager.insert(Notification, [
    {
      userId: users.pm.id,
      workspaceId: DEMO_WORKSPACE_ID,
      type: 'meeting_ready' as const,
      title: `Meeting "${meeting.title}" is ready to review`,
      link: `/meetings/${id}/review`,
      readAt: reviewed ? new Date() : null,
      createdAt: endedAt,
    },
    ...meeting.tasks
      .filter((task) => reviewed && task.assignee !== 'pm')
      .map((task) => ({
        userId: users[task.assignee].id,
        workspaceId: DEMO_WORKSPACE_ID,
        type: 'task_assigned' as const,
        title: `New task assigned to you: ${task.title}`,
        link: '/tasks',
        readAt,
        createdAt: new Date(endedAt.getTime() + 10 * 60 * 1000),
      })),
  ]);
  return segments;
}

const fullName = (user: User) =>
  [user.firstName, user.lastName].filter(Boolean).join(' ');

// The paused LangGraph review (ai-service/scripts/seed_review.py), so the live approval resumes it
function pauseForReview(
  users: Users,
  meeting: DemoMeeting,
  id: string,
  segments: TranscriptSegment[],
  dropThreads: string[],
): void {
  const python = ['venv/Scripts/python.exe', 'venv/bin/python']
    .map((path) => join(AI_SERVICE_DIR, path))
    .find((path) => existsSync(path));
  if (!python) {
    throw new Error(
      'ai-service/venv not found: set up the ai-service first (ai-service/README.md).',
    );
  }
  // Same body as ExtractionService.run → POST /extract
  const request = {
    meetingId: id,
    language: meeting.language,
    meetingDate: localDay(meeting.startedAt),
    meetingStartedAt: meeting.startedAt.toISOString(),
    timezone: DEFAULT_TIMEZONE,
    participants: Object.values(users).map(fullName),
    transcript: segments.map(({ speaker, text, startTime }) => ({
      speaker,
      text,
      startTime,
    })),
  };
  const proposals = {
    summary: meeting.summary,
    decisions: meeting.decisions,
    tasks: meeting.tasks.map(({ assignee, status: _status, ...task }) => ({
      ...task,
      assigneeName: fullName(users[assignee]),
      assigneeEmail: null,
    })),
  };
  const result = spawnSync(python, ['-m', 'scripts.seed_review'], {
    cwd: AI_SERVICE_DIR,
    input: JSON.stringify({ request, proposals, dropThreads }),
    encoding: 'utf8',
    timeout: 60_000,
  });
  if (result.status !== 0) {
    // The last line only: the exception, without the stack
    const reason =
      result.error?.message ?? result.stderr.trim().split('\n').at(-1);
    throw new Error(`The review could not be prepared: ${reason}`);
  }
}

function printSummary(
  accounts: DemoUser[],
  password: string,
  inbox: string | null,
): void {
  const { database, host } = dataSource.options as {
    database: string;
    host: string;
  };
  const width = Math.max(...accounts.map((u) => u.email.length));
  const [pm, dev, , jury] = accounts.map((u) => u.email);
  const emails = inbox
    ? `Email: the assignees' emails arrive in ${inbox} (when SMTP is set up).`
    : `Email: @example.com receives nothing. To show real ones, set DEMO_INBOX in
     backend/.env and run the seed again.`;
  console.log(`
Demo ready in the database "${database}" (${host}).

Workspace: ${WORKSPACE_NAME}
Password of every account: ${password}
${accounts.map((u) => `  ${u.email.padEnd(width)}  ${`${u.firstName} ${u.lastName ?? ''}`.trim().padEnd(17)} ${u.jobTitle.padEnd(13)} ${ROLE_LABELS[u.role]}`).join('\n')}

Scenario (start the ai-service, the backend and the frontend first):
  1. Sign in as ${pm}: the dashboard has 1 meeting to review and 3 tasks to review.
  2. Open "Sprint planning": transcript, summary, decision and tasks.
  3. Open "Réunion de suivi" and review it: approve, edit or reject the 3 tasks, then confirm.
     Trello: connect it in Settings beforehand to see the cards.
     ${emails}
  4. Tasks: the approved ones are there; 1 older task is overdue.
  5. Sign in as ${dev} (private window): new notification, "My tasks", change a status.
  6. Sign in as ${jury}: everything is visible, nothing can be changed.
Run npm run seed:demo again to start over.`);
}

async function main(): Promise<void> {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Refused: NODE_ENV is production.');
  }
  const password = process.env.DEMO_PASSWORD || 'Demo1234!';
  const inbox = demoInbox();
  const accounts = demoUsers(inbox);

  await dataSource.initialize();
  try {
    await dataSource.transaction(async (manager) => {
      const users = await saveUsers(manager, accounts, password);

      // Including the meetings recorded in the demo workspace since the last seed
      const previous = await manager.find(Meeting, {
        where: { workspaceId: DEMO_WORKSPACE_ID },
        select: { id: true },
      });
      // Its members, meetings, tasks, notifications… go with it (ON DELETE CASCADE)
      await manager.delete(Workspace, DEMO_WORKSPACE_ID);
      await manager.insert(Workspace, {
        id: DEMO_WORKSPACE_ID,
        name: WORKSPACE_NAME,
        createdById: users.pm.id,
      });
      await manager.insert(
        WorkspaceMember,
        accounts.map(({ key, role }) => ({
          workspaceId: DEMO_WORKSPACE_ID,
          userId: users[key].id,
          role,
        })),
      );

      for (const [index, meeting] of demoMeetings(new Date()).entries()) {
        const id = meetingId(index);
        const segments = await saveMeeting(manager, users, meeting, id);
        // Before the commit: without a review to resume, nothing is saved
        if (meeting.status === 'to_review') {
          pauseForReview(
            users,
            meeting,
            id,
            segments,
            previous.map((m) => m.id),
          );
        }
      }
    });
  } finally {
    await dataSource.destroy();
  }
  printSummary(accounts, password, inbox);
}

main().catch((error: unknown) => {
  console.error(
    `Demo seed failed, nothing was changed. ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exitCode = 1;
});
