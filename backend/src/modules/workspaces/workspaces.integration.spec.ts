import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { execFileSync } from 'child_process';
import { randomBytes } from 'crypto';
import { existsSync, readFileSync } from 'fs';
import { join } from 'path';
import { parseEnv } from 'util';
import request from 'supertest';
import type { App } from 'supertest/types';
import { DataSource, MigrationInterface } from 'typeorm';
import { postgresConnection } from '../../config/database.config';
import type { AuthService as AuthServiceType } from '../auth/auth.service';
import { CreateUsers1791715122368 } from '../../database/migrations/1791715122368-CreateUsers';
import { AddGoogleAuthToUsers1791753400172 } from '../../database/migrations/1791753400172-AddGoogleAuthToUsers';
import { CreateMeetings1796700952518 } from '../../database/migrations/1796700952518-CreateMeetings';
import { AddMeetingLanguage1796705092405 } from '../../database/migrations/1796705092405-AddMeetingLanguage';
import { CreateTranscriptSegments1796705092406 } from '../../database/migrations/1796705092406-CreateTranscriptSegments';
import { AddMeetingDateAndParticipants1796708933847 } from '../../database/migrations/1796708933847-AddMeetingDateAndParticipants';
import { AddExtraction1796711295423 } from '../../database/migrations/1796711295423-AddExtraction';
import { AddTrello1797915608577 } from '../../database/migrations/1797915608577-AddTrello';
import { AddTrelloBoards1797918792126 } from '../../database/migrations/1797918792126-AddTrelloBoards';
import { EmailNotifications1797923866416 } from '../../database/migrations/1797923866416-EmailNotifications';
import { WorkspacesRoles1798000000000 } from '../../database/migrations/1798000000000-WorkspacesRoles';
import { Notifications1798100000000 } from '../../database/migrations/1798100000000-Notifications';

/*
 * Against a real PostgreSQL (the server of backend/.env), in a throwaway database created and dropped here:
 * the migration backfill, then the API end to end (invites, last manager, job titles, isolation).
 * Skipped, with a warning, when PostgreSQL cannot be reached.
 */

// Jest gives each test file its own copy of process.env (process.loadEnvFile would not reach it):
// the values of backend/.env are copied in, without overriding the ones already set
const envFile = join(__dirname, '..', '..', '..', '.env');
if (existsSync(envFile)) {
  for (const [key, value] of Object.entries(
    parseEnv(readFileSync(envFile, 'utf8')),
  )) {
    process.env[key] ??= value;
  }
}
const connection = postgresConnection((key) => process.env[key]);

// Synchronous check, so the suite can be skipped up front
function postgresReachable(): boolean {
  const script = `
    const { Client } = require(${JSON.stringify(require.resolve('pg'))});
    const c = new Client(JSON.parse(process.env.MEETMIND_PG_CHECK));
    c.connect().then(() => c.end()).then(() => process.exit(0), () => process.exit(1));`;
  try {
    // The settings go through the environment: a password on a Windows command line can be mangled
    const settings = JSON.stringify({
      host: connection.host,
      port: connection.port,
      user: connection.username,
      password: connection.password,
      database: 'postgres',
      connectionTimeoutMillis: 3000,
    });
    execFileSync(process.execPath, ['-e', script], {
      timeout: 8000,
      stdio: 'ignore',
      env: { ...process.env, MEETMIND_PG_CHECK: settings },
    });
    return true;
  } catch {
    return false;
  }
}

const reachable = postgresReachable();
if (!reachable) {
  console.warn(
    'workspaces.integration.spec: PostgreSQL is not reachable (backend/.env), the integration tests are skipped.',
  );
}
const describeDb = reachable ? describe : describe.skip;

const BEFORE: (new () => MigrationInterface)[] = [
  CreateUsers1791715122368,
  AddGoogleAuthToUsers1791753400172,
  CreateMeetings1796700952518,
  AddMeetingLanguage1796705092405,
  CreateTranscriptSegments1796705092406,
  AddMeetingDateAndParticipants1796708933847,
  AddExtraction1796711295423,
  AddTrello1797915608577,
  AddTrelloBoards1797918792126,
  EmailNotifications1797923866416,
];

// Real database work (CREATE DATABASE, migrations, app start): the 5 s default is too short
// when every suite runs in parallel
jest.setTimeout(30_000);

describeDb('Workspaces (PostgreSQL integration)', () => {
  const database = `meetmind_test_${randomBytes(6).toString('hex')}`;
  // CREATE / DROP DATABASE run on the "postgres" maintenance database
  const onAdminDatabase = async (sql: string) => {
    const admin = new DataSource({ ...connection, database: 'postgres' });
    await admin.initialize();
    try {
      await admin.query(sql);
    } finally {
      await admin.destroy();
    }
  };

  const dataSource = (migrations: (new () => MigrationInterface)[]) =>
    new DataSource({ ...connection, database, migrations });

  beforeAll(() => onAdminDatabase(`CREATE DATABASE "${database}"`));

  afterAll(() =>
    onAdminDatabase(`DROP DATABASE IF EXISTS "${database}" WITH (FORCE)`),
  );

  // ===== Migration =====

  describe('migration WorkspacesRoles', () => {
    let db: DataSource;
    const ids = {
      feriel: '11111111-1111-4111-8111-111111111111',
      adam: '22222222-2222-4222-8222-222222222222',
      meetingF: '33333333-3333-4333-8333-333333333333',
      meetingA: '44444444-4444-4444-8444-444444444444',
    };

    afterAll(() => db?.destroy());

    it('backfills one workspace per user with their meetings, tasks and Trello board', async () => {
      // The schema before, with data
      const before = dataSource(BEFORE);
      await before.initialize();
      await before.runMigrations();
      await before.query(
        `INSERT INTO "users" ("id", "email", "password", "firstName") VALUES
           ($1, 'feriel@example.com', 'x', 'Feriel'), ($2, 'adam.smith@example.com', NULL, NULL)`,
        [ids.feriel, ids.adam],
      );
      await before.query(
        `INSERT INTO "meetings" ("id", "title", "createdById") VALUES ($1, 'Feriel sync', $2), ($3, 'Adam sync', $4)`,
        [ids.meetingF, ids.feriel, ids.meetingA, ids.adam],
      );
      await before.query(
        `INSERT INTO "tasks" ("meetingId", "position", "title", "sourceQuote", "status") VALUES
           ($1, 0, 'F task', 'q', 'todo'), ($1, 1, 'F task 2', 'q', 'proposed'), ($2, 0, 'A task', 'q', 'todo')`,
        [ids.meetingF, ids.meetingA],
      );
      await before.query(
        `INSERT INTO "trello_connections" ("userId", "tokenEncrypted", "trelloMemberId", "trelloUsername",
           "boardId", "boardName", "boardUrl", "listId", "listName")
         VALUES ($1, 'v1:x', 'm1', 'feriel', 'board-1', 'Sprint', 'https://trello.com/b/1', 'list-1', 'To Do'),
                ($2, 'v1:y', 'm2', 'adam', NULL, NULL, NULL, NULL, NULL)`,
        [ids.feriel, ids.adam],
      );
      await before.destroy();

      db = dataSource([...BEFORE, WorkspacesRoles1798000000000]);
      await db.initialize();
      const ran = await db.runMigrations();
      expect(ran.map((m) => m.name)).toEqual(['WorkspacesRoles1798000000000']);

      const workspaces: { id: string; name: string; createdById: string }[] =
        await db.query(`SELECT "id", "name", "createdById" FROM "workspaces"`);
      expect(workspaces.map((w) => w.name).sort()).toEqual([
        "Feriel's workspace",
        "adam.smith's workspace", // no first name: the email's local part
      ]);
      const wsOf = (userId: string) =>
        workspaces.find((w) => w.createdById === userId)!.id;

      // Each user is the manager of their workspace
      const members: { workspaceId: string; userId: string; role: string }[] =
        await db.query(
          `SELECT "workspaceId", "userId", "role" FROM "workspace_members"`,
        );
      expect(members).toHaveLength(2);
      for (const member of members) {
        expect(member).toMatchObject({
          workspaceId: wsOf(member.userId),
          role: 'manager',
        });
      }

      // Meetings and tasks in their owner's workspace
      const meetings: { id: string; workspaceId: string }[] = await db.query(
        `SELECT "id", "workspaceId" FROM "meetings"`,
      );
      expect(meetings).toEqual(
        expect.arrayContaining([
          { id: ids.meetingF, workspaceId: wsOf(ids.feriel) },
          { id: ids.meetingA, workspaceId: wsOf(ids.adam) },
        ]),
      );
      const tasks: { title: string; workspaceId: string }[] = await db.query(
        `SELECT "title", "workspaceId" FROM "tasks" ORDER BY "title" COLLATE "C"`,
      );
      expect(tasks).toEqual([
        { title: 'A task', workspaceId: wsOf(ids.adam) },
        { title: 'F task', workspaceId: wsOf(ids.feriel) },
        { title: 'F task 2', workspaceId: wsOf(ids.feriel) },
      ]);

      // Feriel's board became her workspace's; Adam had none
      const targets: Record<string, unknown>[] = await db.query(
        `SELECT "workspaceId", "boardId", "boardName", "boardUrl", "listId", "listName", "connectedUserId"
         FROM "workspace_trello_targets"`,
      );
      expect(targets).toEqual([
        {
          workspaceId: wsOf(ids.feriel),
          boardId: 'board-1',
          boardName: 'Sprint',
          boardUrl: 'https://trello.com/b/1',
          listId: 'list-1',
          listName: 'To Do',
          connectedUserId: ids.feriel,
        },
      ]);

      // NOT NULL from now on
      await expect(
        db.query(
          `INSERT INTO "meetings" ("title", "createdById") VALUES ('No workspace', $1)`,
          [ids.feriel],
        ),
      ).rejects.toThrow(/workspaceId/);
    });

    it('reverts cleanly (Trello target back on the user), then applies again', async () => {
      await db.undoLastMigration();

      const tables: { table_name: string }[] = await db.query(
        `SELECT table_name FROM information_schema.tables WHERE table_name LIKE 'workspace%'`,
      );
      expect(tables).toEqual([]);
      const [conn] = await db.query(
        `SELECT "boardId", "listId", "listName" FROM "trello_connections" WHERE "userId" = $1`,
        [ids.feriel],
      );
      expect(conn).toEqual({
        boardId: 'board-1',
        listId: 'list-1',
        listName: 'To Do',
      });
      const meetingColumns: { column_name: string }[] = await db.query(
        `SELECT column_name FROM information_schema.columns WHERE table_name = 'meetings' AND column_name = 'workspaceId'`,
      );
      expect(meetingColumns).toEqual([]);

      await db.runMigrations();
      const [{ count }] = await db.query(
        `SELECT count(*)::int AS count FROM "workspaces"`,
      );
      expect(count).toBe(2);
    });
  });

  // ===== API, end to end =====

  describe('API', () => {
    let app: INestApplication<App>;
    let db: DataSource;
    let authService: AuthServiceType;

    type Session = { token: string; id: string; workspaceId: string };
    const sessions: Record<string, Session> = {};

    const http = () => request(app.getHttpServer());
    const as = (
      who: string,
      method: 'get' | 'post' | 'patch' | 'delete',
      path: string,
      workspaceId: string | null = sessions[who].workspaceId,
    ) => {
      let req = http()
        [method](path)
        .set('Authorization', `Bearer ${sessions[who].token}`);
      if (workspaceId) req = req.set('X-Workspace-Id', workspaceId);
      return req;
    };

    async function register(who: string, firstName: string): Promise<void> {
      const response = await http()
        .post('/auth/register')
        .send({
          email: `${who}-${randomBytes(3).toString('hex')}@example.com`,
          password: 'Password1',
          firstName,
        })
        .expect(201);
      const body = response.body as {
        accessToken: string;
        user: { id: string };
      };
      const workspaces = (
        await http()
          .get('/workspaces')
          .set('Authorization', `Bearer ${body.accessToken}`)
          .expect(200)
      ).body as { id: string; name: string; role: string }[];
      // Every new account gets its own workspace, as its manager
      expect(workspaces).toEqual([
        expect.objectContaining({
          name: `${firstName}'s workspace`,
          role: 'manager',
        }),
      ]);
      sessions[who] = {
        token: body.accessToken,
        id: body.user.id,
        workspaceId: workspaces[0].id,
      };
    }

    async function invite(
      who: string,
      role: string,
    ): Promise<{ token: string; url: string }> {
      const response = await as(
        who,
        'post',
        `/workspaces/${sessions[who].workspaceId}/invites`,
        null,
      )
        .send({ role })
        .expect(201);
      const { url } = response.body as { url: string };
      return { url, token: url.split('/invite/')[1] };
    }

    beforeAll(async () => {
      // The migrations after WorkspacesRoles (applied by the block above)
      const latest = dataSource([
        ...BEFORE,
        WorkspacesRoles1798000000000,
        Notifications1798100000000,
      ]);
      await latest.initialize();
      await latest.runMigrations();
      await latest.destroy();

      process.env.DB_NAME = database;
      process.env.DB_MIGRATIONS_RUN = 'false';
      process.env.DB_SYNCHRONIZE = 'false';
      process.env.SMTP_HOST = ''; // never send real emails from the tests
      process.env.FRONTEND_URL = 'http://localhost:3000';
      // Loaded only now: the configuration reads the environment set just above
      const { AppModule } =
        jest.requireActual<typeof import('../../app.module')>(
          '../../app.module',
        );
      const { AuthService } = jest.requireActual<
        typeof import('../auth/auth.service')
      >('../auth/auth.service');
      const moduleRef = await Test.createTestingModule({
        imports: [AppModule],
      }).compile();
      app = moduleRef.createNestApplication();
      app.useGlobalPipes(
        new ValidationPipe({ whitelist: true, transform: true }),
      );
      await app.init();
      db = app.get(DataSource);
      authService = app.get(AuthService);

      await register('boss', 'Boss');
      await register('member', 'Mia');
      await register('viewer', 'Vic');
      await register('outsider', 'Otto');
    }, 30_000);

    afterAll(() => app?.close());

    describe('invites', () => {
      it('shows the invite publicly, then adds the user with the invite role', async () => {
        const { token, url } = await invite('boss', 'member');
        expect(url).toMatch(
          /^http:\/\/localhost:3000\/invite\/[A-Za-z0-9_-]{43}$/,
        );

        const info = await http().get(`/invites/${token}`).expect(200);
        expect(info.body).toMatchObject({
          workspaceName: "Boss's workspace",
          inviterName: 'Boss',
          role: 'member',
          status: 'valid',
        });

        const accepted = await as(
          'member',
          'post',
          `/invites/${token}/accept`,
          null,
        ).expect(200);
        expect(accepted.body).toMatchObject({
          workspaceId: sessions.boss.workspaceId,
          role: 'member',
          alreadyMember: false,
        });

        const mine = await as('member', 'get', '/workspaces', null).expect(200);
        expect(mine.body).toEqual(
          expect.arrayContaining([
            expect.objectContaining({
              id: sessions.boss.workspaceId,
              role: 'member',
            }),
          ]),
        );
        const after = await http().get(`/invites/${token}`).expect(200);
        expect(after.body.status).toBe('used');

        // The new member's bell, in the joined workspace only
        const bell = await as(
          'member',
          'get',
          '/notifications',
          sessions.boss.workspaceId,
        ).expect(200);
        expect(bell.body).toMatchObject({
          unreadCount: 1,
          items: [
            {
              type: 'workspace_joined',
              title: "You were added to Boss's workspace",
              link: '/dashboard',
              read: false,
            },
          ],
        });
        const ownWorkspace = await as('member', 'get', '/notifications').expect(
          200,
        );
        expect(ownWorkspace.body).toEqual({ unreadCount: 0, items: [] });

        await as(
          'member',
          'post',
          '/notifications/read-all',
          sessions.boss.workspaceId,
        ).expect(204);
        const read = await as(
          'member',
          'get',
          '/notifications',
          sessions.boss.workspaceId,
        ).expect(200);
        expect(read.body.unreadCount).toBe(0);
        expect(read.body.items[0].read).toBe(true);
      });

      it('accepting twice is idempotent', async () => {
        const { token } = await invite('boss', 'viewer');
        await as('viewer', 'post', `/invites/${token}/accept`, null).expect(
          200,
        );
        const again = await as(
          'viewer',
          'post',
          `/invites/${token}/accept`,
          null,
        ).expect(200);
        expect(again.body).toMatchObject({
          role: 'viewer',
          alreadyMember: true,
        });

        const [{ count }] = await db.query(
          `SELECT count(*)::int AS count FROM "workspace_members" WHERE "workspaceId" = $1 AND "userId" = $2`,
          [sessions.boss.workspaceId, sessions.viewer.id],
        );
        expect(count).toBe(1);
      });

      it('refuses an invite already used by someone else (409)', async () => {
        const { token } = await invite('boss', 'manager');
        await as('outsider', 'post', `/invites/${token}/accept`, null).expect(
          200,
        );
        // Undo the membership, the invite stays used
        await db.query(
          `DELETE FROM "workspace_members" WHERE "workspaceId" = $1 AND "userId" = $2`,
          [sessions.boss.workspaceId, sessions.outsider.id],
        );
        const fresh = randomBytes(3).toString('hex');
        await register(`late-${fresh}`, 'Late');
        await as(
          `late-${fresh}`,
          'post',
          `/invites/${token}/accept`,
          null,
        ).expect(409);
      });

      it('refuses an expired invite (410), and says so publicly', async () => {
        const { token } = await invite('boss', 'member');
        await db.query(
          `UPDATE "workspace_invites" SET "expiresAt" = now() - interval '1 minute' WHERE "token" = $1`,
          [token],
        );
        const info = await http().get(`/invites/${token}`).expect(200);
        expect(info.body.status).toBe('expired');
        const fresh = randomBytes(3).toString('hex');
        await register(`exp-${fresh}`, 'Exp');
        await as(
          `exp-${fresh}`,
          'post',
          `/invites/${token}/accept`,
          null,
        ).expect(410);
        const [{ count }] = await db.query(
          `SELECT count(*)::int AS count FROM "workspace_members" WHERE "userId" = $1 AND "workspaceId" = $2`,
          [sessions[`exp-${fresh}`].id, sessions.boss.workspaceId],
        );
        expect(count).toBe(0);
      });

      it('an unknown token is a 404', async () => {
        await http()
          .get(`/invites/${'z'.repeat(43)}`)
          .expect(404);
      });
    });

    describe('sign-up from an invite link', () => {
      const freshEmail = () =>
        `new-${randomBytes(4).toString('hex')}@example.com`;
      const signUp = async (invite?: string) =>
        (
          await http()
            .post('/auth/register')
            .send({
              email: freshEmail(),
              password: 'Password1',
              firstName: 'Nora',
              invite,
            })
            .expect(201)
        ).body as {
          accessToken: string;
          user: { id: string };
          joinedWorkspaceId?: string;
        };
      const workspacesOf = async (token: string) =>
        (
          await http()
            .get('/workspaces')
            .set('Authorization', `Bearer ${token}`)
            .expect(200)
        ).body as { id: string; name: string; role: string }[];

      it('email/password: only the invited workspace, with the invite role', async () => {
        const { token } = await invite('boss', 'viewer');
        const session = await signUp(token);

        expect(session.joinedWorkspaceId).toBe(sessions.boss.workspaceId);
        const mine = await workspacesOf(session.accessToken);
        expect(mine).toHaveLength(1);
        expect(mine[0]).toMatchObject({
          id: sessions.boss.workspaceId,
          role: 'viewer',
        });
      });

      it('Google: only the invited workspace, with the invite role', async () => {
        const { token } = await invite('boss', 'member');
        const user = await authService.validateGoogleUser(
          {
            providerId: randomBytes(6).toString('hex'),
            email: freshEmail(),
            firstName: 'Gina',
            lastName: null,
            avatarUrl: null,
          },
          token,
        );

        expect(user.joinedWorkspaceId).toBe(sessions.boss.workspaceId);
        const mine = await workspacesOf(await authService.signToken(user));
        expect(mine).toHaveLength(1);
        expect(mine[0]).toMatchObject({
          id: sessions.boss.workspaceId,
          role: 'member',
        });
      });

      it.each([
        ['no invite', () => Promise.resolve(undefined)],
        [
          'an expired invite',
          async () => {
            const { token } = await invite('boss', 'member');
            await db.query(
              `UPDATE "workspace_invites" SET "expiresAt" = now() - interval '1 minute' WHERE "token" = $1`,
              [token],
            );
            return token;
          },
        ],
      ])('%s: a personal workspace, as its manager', async (_label, make) => {
        const session = await signUp(await make());

        expect(session.joinedWorkspaceId).toBeUndefined();
        expect(await workspacesOf(session.accessToken)).toEqual([
          expect.objectContaining({
            name: "Nora's workspace",
            role: 'manager',
          }),
        ]);
      });

      it('without any workspace left: an empty list, the profile works, and one can be created', async () => {
        const { token } = await invite('boss', 'member');
        const session = await signUp(token);
        const auth = { Authorization: `Bearer ${session.accessToken}` };
        await http()
          .delete(
            `/workspaces/${sessions.boss.workspaceId}/members/${session.user.id}`,
          )
          .set(auth)
          .expect(204);

        expect(await workspacesOf(session.accessToken)).toEqual([]);
        await http().get('/users/me').set(auth).expect(200);
        await http()
          .post('/workspaces')
          .set(auth)
          .send({ name: 'Fresh start' })
          .expect(201);
        expect(await workspacesOf(session.accessToken)).toEqual([
          expect.objectContaining({ name: 'Fresh start', role: 'manager' }),
        ]);
      });
    });

    describe('task counts of the meeting lists', () => {
      it('counts all but the rejected tasks, only the proposed ones in to_review, for every role', async () => {
        const ws = sessions.boss.workspaceId;
        const create = async (
          title: string,
          status: string,
          tasks: string[],
        ) => {
          const created = await as('boss', 'post', '/meetings', ws)
            .send({ title })
            .expect(201);
          const { id } = created.body as { id: string };
          await db.query(
            `UPDATE "meetings" SET "status" = $2 WHERE "id" = $1`,
            [id, status],
          );
          for (const [position, taskStatus] of tasks.entries()) {
            await db.query(
              `INSERT INTO "tasks" ("meetingId", "workspaceId", "position", "title", "sourceQuote", "status")
               VALUES ($1, $2, $3, 'T', 'q', $4)`,
              [id, ws, position, taskStatus],
            );
          }
          return id;
        };
        const expected = {
          [await create('Reviewed', 'done', [
            'todo',
            'in_progress',
            'done',
            'rejected',
          ])]: 3,
          [await create('Waiting', 'to_review', [
            'proposed',
            'proposed',
            'todo',
            'rejected',
          ])]: 2,
          [await create('Empty', 'draft', [])]: 0,
        };

        type Row = { id: string; taskCount: number };
        const countsIn = (rows: Row[]) =>
          Object.fromEntries(
            rows
              .filter((row) => row.id in expected)
              .map((row) => [row.id, row.taskCount]),
          );
        for (const role of ['manager', 'member', 'viewer']) {
          const { token } = await invite('boss', role);
          const joined = await http()
            .post('/auth/register')
            .send({
              email: `count-${randomBytes(4).toString('hex')}@example.com`,
              password: 'Password1',
              invite: token,
            })
            .expect(201);
          const read = async (path: string) =>
            (
              await http()
                .get(path)
                .set(
                  'Authorization',
                  `Bearer ${(joined.body as { accessToken: string }).accessToken}`,
                )
                .set('X-Workspace-Id', ws)
                .expect(200)
            ).body as unknown;

          expect(countsIn((await read('/meetings')) as Row[])).toEqual(
            expected,
          );
          const summary = (await read('/dashboard/summary')) as {
            recentMeetings: Row[];
          };
          expect(countsIn(summary.recentMeetings)).toEqual(expected);
          // The next tests need the boss to be the only manager
          await db.query(
            `DELETE FROM "workspace_members" WHERE "workspaceId" = $1 AND "userId" = $2`,
            [ws, (joined.body as { user: { id: string } }).user.id],
          );
        }
      });
    });

    describe('members and roles', () => {
      it('lists members with their job title (saved with PATCH /users/me)', async () => {
        const saved = await as('member', 'patch', '/users/me', null)
          .send({ jobTitle: '  Designer  ' })
          .expect(200);
        expect(saved.body.jobTitle).toBe('Designer');

        const members = await as(
          'viewer',
          'get',
          `/workspaces/${sessions.boss.workspaceId}/members`,
          null,
        ).expect(200);
        const mia = (
          members.body as {
            userId: string;
            jobTitle: string;
            role: string;
            name: string;
            email: string;
          }[]
        ).find((m) => m.userId === sessions.member.id);
        expect(mia).toMatchObject({
          name: 'Mia',
          role: 'member',
          jobTitle: 'Designer',
        });
        expect(mia?.email).toContain('@example.com');
      });

      it('refuses a job title over 50 characters', async () => {
        await as('member', 'patch', '/users/me', null)
          .send({ jobTitle: 'x'.repeat(51) })
          .expect(400);
      });

      const nameOf = async (userId: string) =>
        (
          await db.query<{ firstName: string; lastName: string | null }[]>(
            'SELECT "firstName", "lastName" FROM "users" WHERE "id" = $1',
            [userId],
          )
        )[0];

      it('updates the name with PATCH /users/me (and the members list follows)', async () => {
        const saved = await as('outsider', 'patch', '/users/me', null)
          .send({ name: '  Otto   von Bismarck ' })
          .expect(200);
        expect(saved.body).toMatchObject({
          id: sessions.outsider.id,
          firstName: 'Otto',
          lastName: 'von Bismarck',
          name: 'Otto von Bismarck',
          googleSignIn: false,
        });
        expect(await nameOf(sessions.outsider.id)).toEqual({
          firstName: 'Otto',
          lastName: 'von Bismarck',
        });

        // Only the name changed: the job title is kept when it is not sent
        await as('outsider', 'patch', '/users/me', null)
          .send({ jobTitle: 'QA' })
          .expect(200);
        const both = await as('outsider', 'patch', '/users/me', null)
          .send({ name: 'Otto' })
          .expect(200);
        expect(both.body).toMatchObject({
          name: 'Otto',
          lastName: null,
          jobTitle: 'QA',
        });

        // The workspace keeps its name ("Otto's workspace")
        const own = await as('outsider', 'get', '/workspaces', null).expect(
          200,
        );
        expect((own.body as { name: string }[])[0].name).toBe(
          "Otto's workspace",
        );
      });

      it.each([
        ['empty', ''],
        ['blank', '   '],
        ['one character', 'A'],
        ['over 60 characters', 'x'.repeat(61)],
        ['null', null],
        ['not text', 42],
      ])('refuses a %s name', async (_label, name) => {
        await as('outsider', 'patch', '/users/me', null)
          .send({ name })
          .expect(400);
        expect((await nameOf(sessions.outsider.id)).firstName).toBe('Otto');
      });

      it("cannot change another user's name", async () => {
        const before = await nameOf(sessions.member.id);
        // An id in the body is ignored: PATCH /users/me is always the caller
        await as('outsider', 'patch', '/users/me', null)
          .send({
            name: 'Hacked Name',
            id: sessions.member.id,
            userId: sessions.member.id,
          })
          .expect(200);
        expect(await nameOf(sessions.member.id)).toEqual(before);
        expect((await nameOf(sessions.outsider.id)).firstName).toBe('Hacked');
        // There is no route to edit someone else
        await as('outsider', 'patch', `/users/${sessions.member.id}`, null)
          .send({ name: 'Hacked Name' })
          .expect(404);
        expect(await nameOf(sessions.member.id)).toEqual(before);
        // Unsigned: 401
        await http().patch('/users/me').send({ name: 'Nobody' }).expect(401);
        await as('outsider', 'patch', '/users/me', null)
          .send({ name: 'Otto' })
          .expect(200);
      });

      it('cannot demote or remove the last manager', async () => {
        const ws = sessions.boss.workspaceId;
        await as(
          'boss',
          'patch',
          `/workspaces/${ws}/members/${sessions.boss.id}`,
          null,
        )
          .send({ role: 'member' })
          .expect(409);
        await as(
          'boss',
          'delete',
          `/workspaces/${ws}/members/${sessions.boss.id}`,
          null,
        ).expect(409);

        const [{ role }] = await db.query(
          `SELECT "role" FROM "workspace_members" WHERE "workspaceId" = $1 AND "userId" = $2`,
          [ws, sessions.boss.id],
        );
        expect(role).toBe('manager');
      });

      it('with a second manager, the first can step down', async () => {
        const ws = sessions.boss.workspaceId;
        await as(
          'boss',
          'patch',
          `/workspaces/${ws}/members/${sessions.member.id}`,
          null,
        )
          .send({ role: 'manager' })
          .expect(200);
        await as(
          'boss',
          'patch',
          `/workspaces/${ws}/members/${sessions.boss.id}`,
          null,
        )
          .send({ role: 'member' })
          .expect(200);
        // Back as before
        await as(
          'member',
          'patch',
          `/workspaces/${ws}/members/${sessions.boss.id}`,
          null,
        )
          .send({ role: 'manager' })
          .expect(200);
        await as(
          'boss',
          'patch',
          `/workspaces/${ws}/members/${sessions.member.id}`,
          null,
        )
          .send({ role: 'member' })
          .expect(200);
      });

      it('a member cannot change roles or remove others, but can leave', async () => {
        const ws = sessions.boss.workspaceId;
        await as(
          'member',
          'patch',
          `/workspaces/${ws}/members/${sessions.viewer.id}`,
          null,
        )
          .send({ role: 'manager' })
          .expect(403);
        await as(
          'member',
          'delete',
          `/workspaces/${ws}/members/${sessions.viewer.id}`,
          null,
        ).expect(403);
        await as(
          'viewer',
          'delete',
          `/workspaces/${ws}/members/${sessions.viewer.id}`,
          null,
        ).expect(204);
        await as('viewer', 'get', '/meetings', ws).expect(403);
      });
    });

    describe('isolation on real queries', () => {
      it("a meeting of workspace A is invisible from workspace B and to B's members", async () => {
        const wsA = sessions.boss.workspaceId;
        const created = await as('boss', 'post', '/meetings', wsA)
          .send({ title: 'Secret roadmap' })
          .expect(201);
        const meetingId = (created.body as { id: string; workspaceId: string })
          .id;
        expect(created.body.workspaceId).toBe(wsA);

        // The member of A sees it
        const list = await as('member', 'get', '/meetings', wsA).expect(200);
        expect((list.body as { id: string }[]).map((m) => m.id)).toContain(
          meetingId,
        );

        // The boss's other workspace does not
        const other = await as('boss', 'post', '/workspaces', null)
          .send({ name: 'Side project' })
          .expect(201);
        const wsOther = (other.body as { id: string }).id;
        const otherList = await as('boss', 'get', '/meetings', wsOther).expect(
          200,
        );
        expect(otherList.body).toEqual([]);
        await as('boss', 'get', `/meetings/${meetingId}`, wsOther).expect(404);

        // A user of another workspace: 403 on A, 404 when asking with their own
        await as('outsider', 'get', '/meetings', wsA).expect(403);
        await as('outsider', 'get', `/meetings/${meetingId}`, wsA).expect(403);
        await as('outsider', 'get', '/tasks', wsA).expect(403);
        await as('outsider', 'get', '/dashboard/summary', wsA).expect(403);
        await as('outsider', 'get', `/meetings/${meetingId}`).expect(404);

        // Dashboard counts are per workspace
        const dashA = await as('boss', 'get', '/dashboard/summary', wsA).expect(
          200,
        );
        expect(dashA.body.meetingsThisMonth).toBeGreaterThanOrEqual(1);
        const dashOther = await as(
          'boss',
          'get',
          '/dashboard/summary',
          wsOther,
        ).expect(200);
        expect(dashOther.body.meetingsThisMonth).toBe(0);
      });

      it('the same user gets different meetings with X-Workspace-Id A and B', async () => {
        // The member of A creates their own workspace B (they are its project manager)
        const created = await as('member', 'post', '/workspaces', null)
          .send({ name: 'Side project' })
          .expect(201);
        const wsB = (created.body as { id: string }).id;
        const wsA = sessions.boss.workspaceId;

        await as('boss', 'post', '/meetings', wsA)
          .send({ title: 'Only in A' })
          .expect(201);
        await as('member', 'post', '/meetings', wsB)
          .send({ title: 'Only in B' })
          .expect(201);

        const titles = async (workspaceId: string) =>
          (
            (await as('member', 'get', '/meetings', workspaceId).expect(200))
              .body as { title: string; workspaceId: string }[]
          ).map((m) => m.title);

        const inA = await titles(wsA);
        const inB = await titles(wsB);
        expect(inA).toContain('Only in A');
        expect(inA).not.toContain('Only in B');
        expect(inB).toEqual(['Only in B']);

        // Same for the tasks summary and the dashboard: scoped by the header too
        const dashboardB = await as(
          'member',
          'get',
          '/dashboard/summary',
          wsB,
        ).expect(200);
        expect(
          (
            dashboardB.body as { recentMeetings: { title: string }[] }
          ).recentMeetings.map((m) => m.title),
        ).toEqual(['Only in B']);

        // Both workspaces are listed for this user, with their role in each
        const mine = await as('member', 'get', '/workspaces', null).expect(200);
        expect(
          (mine.body as { id: string; role: string }[]).map((w) => [
            w.id,
            w.role,
          ]),
        ).toEqual(
          expect.arrayContaining([
            [wsA, 'member'],
            [wsB, 'manager'],
          ]),
        );
      });

      it('a member cannot create a meeting (403)', async () => {
        await as('member', 'post', '/meetings', sessions.boss.workspaceId)
          .send({ title: 'Nope' })
          .expect(403);
      });
    });
  });
});
