import {
  ExecutionContext,
  INestApplication,
  ValidationPipe,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { DashboardController } from '../dashboard/dashboard.controller';
import { DashboardService } from '../dashboard/dashboard.service';
import { ExtractionController } from '../extraction/extraction.controller';
import { ExtractionService } from '../extraction/extraction.service';
import { TaskNotificationsService } from '../mail/task-notifications.service';
import { MeetingsController } from '../meetings/meetings.controller';
import { MeetingsService } from '../meetings/meetings.service';
import { TranscriptsService } from '../meetings/transcripts.service';
import { TasksController } from '../tasks/tasks.controller';
import { TasksService } from '../tasks/tasks.service';
import { TrelloController } from '../trello/trello.controller';
import { TrelloService } from '../trello/trello.service';
import { UsersController } from '../users/users.controller';
import { UsersService } from '../users/users.service';
import type { WorkspaceRole } from './roles';
import { RolesGuard, WorkspaceGuard } from './workspace.guard';
import {
  InvitesController,
  WorkspacesController,
} from './workspaces.controller';
import { WorkspacesService } from './workspaces.service';

// The real controllers and guards (WorkspaceGuard, RolesGuard) over mocked services:
// which requests reach a service, which are refused with 403.
describe('Workspace access control (HTTP)', () => {
  let app: INestApplication<App>;

  const WS_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const WS_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  const MEETING = '11111111-1111-4111-8111-111111111111';
  const TASK = '22222222-2222-4222-8222-222222222222';
  const OTHER_USER = '33333333-3333-4333-8333-333333333333';

  // user → workspace → role
  const memberships: Record<string, Record<string, WorkspaceRole>> = {
    'user-manager': { [WS_A]: 'manager' },
    'user-member': { [WS_A]: 'member' },
    'user-viewer': { [WS_A]: 'viewer' },
    'user-b': { [WS_B]: 'manager' },
  };

  const ok = () => jest.fn().mockResolvedValue({});
  const meetings = {
    findAll: jest.fn().mockResolvedValue([]),
    findOne: ok(),
    create: ok(),
    update: ok(),
    remove: jest.fn().mockResolvedValue(undefined),
  };
  const transcripts = { findForMeeting: jest.fn().mockResolvedValue([]) };
  const tasks = {
    findAll: jest.fn().mockResolvedValue([]),
    summary: ok(),
    update: ok(),
  };
  const notifications = { resend: ok() };
  const dashboard = { summary: ok() };
  const extraction = {
    requestExtraction: ok(),
    getResults: ok(),
    review: ok(),
  };
  const trello = {
    authUrl: jest.fn().mockReturnValue({ url: 'x' }),
    connect: ok(),
    disconnect: jest.fn().mockResolvedValue(undefined),
    status: ok(),
    createBoard: ok(),
    boards: jest.fn().mockResolvedValue([]),
    lists: jest.fn().mockResolvedValue([]),
    setTarget: ok(),
    sendTask: ok(),
    recent: ok(),
  };
  const users = {
    profile: ok(),
    updateProfile: ok(),
    settings: ok(),
    updateSettings: ok(),
  };
  const workspaces = {
    roleOf: jest.fn((workspaceId: string, userId: string) =>
      Promise.resolve(memberships[userId]?.[workspaceId] ?? null),
    ),
    listForUser: jest.fn().mockResolvedValue([]),
    create: ok(),
    rename: ok(),
    members: jest.fn().mockResolvedValue([]),
    updateRole: ok(),
    removeMember: jest.fn().mockResolvedValue(undefined),
    createInvite: ok(),
    inviteInfo: ok(),
    acceptInvite: ok(),
  };
  const services = [
    meetings,
    transcripts,
    tasks,
    notifications,
    dashboard,
    extraction,
    trello,
    users,
  ];

  // The JWT is replaced by an "x-test-user" header
  const fakeJwt = {
    canActivate: (context: ExecutionContext) => {
      const req = context
        .switchToHttp()
        .getRequest<{ headers: Record<string, string>; user?: unknown }>();
      const id = req.headers['x-test-user'];
      if (!id) return false;
      req.user = {
        id,
        email: `${id}@example.com`,
        firstName: null,
        lastName: null,
      };
      return true;
    },
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [
        MeetingsController,
        TasksController,
        DashboardController,
        ExtractionController,
        TrelloController,
        UsersController,
        WorkspacesController,
        InvitesController,
      ],
      providers: [
        WorkspaceGuard,
        RolesGuard,
        { provide: MeetingsService, useValue: meetings },
        { provide: TranscriptsService, useValue: transcripts },
        { provide: TasksService, useValue: tasks },
        { provide: TaskNotificationsService, useValue: notifications },
        { provide: DashboardService, useValue: dashboard },
        { provide: ExtractionService, useValue: extraction },
        { provide: TrelloService, useValue: trello },
        { provide: UsersService, useValue: users },
        { provide: WorkspacesService, useValue: workspaces },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue(fakeJwt)
      .compile();

    app = moduleRef.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, transform: true }),
    );
    await app.init();
  });

  afterAll(() => app.close());

  beforeEach(() => {
    for (const service of [...services, workspaces]) {
      for (const fn of Object.values(service)) (fn as jest.Mock).mockClear();
    }
  });

  type Method = 'get' | 'post' | 'patch' | 'delete';
  const call = (
    user: string,
    method: Method,
    path: string,
    workspace: string | null = WS_A,
    body: object = {},
  ) => {
    let req = request(app.getHttpServer())
      [method](path)
      .set('x-test-user', user);
    if (workspace) req = req.set('X-Workspace-Id', workspace);
    return method === 'get' || method === 'delete' ? req : req.send(body);
  };
  const noServiceCalled = () => {
    for (const service of services) {
      for (const fn of Object.values(service)) {
        expect(fn as jest.Mock).not.toHaveBeenCalled();
      }
    }
  };

  // Routes that change something: [method, path, body]
  const meetingBody = { title: 'Sprint planning' };
  const managerOnlyWrites: [Method, string, object][] = [
    ['post', '/meetings', meetingBody],
    ['patch', `/meetings/${MEETING}`, { title: 'New title' }],
    ['delete', `/meetings/${MEETING}`, {}],
    ['post', `/meetings/${MEETING}/extract`, {}],
    ['post', `/meetings/${MEETING}/review`, { tasks: [] }],
    ['post', `/tasks/${TASK}/notify`, {}],
    ['post', '/trello/connect', { token: 'abc123' }],
    ['delete', '/trello/connect', {}],
    [
      'patch',
      '/trello/target',
      {
        boardId: 'b'.repeat(24),
        boardName: 'B',
        listId: 'c'.repeat(24),
        listName: 'L',
      },
    ],
    ['post', '/trello/boards', { name: 'Sprint' }],
    ['post', `/trello/tasks/${TASK}/send`, {}],
    ['patch', '/users/me/settings', { emailAssignees: false }],
  ];
  const managerOnlyReads: [Method, string][] = [
    ['get', '/trello/status'],
    ['get', '/trello/boards'],
    ['get', '/trello/auth-url'],
  ];
  const workspaceAdmin: [Method, string, object][] = [
    ['patch', `/workspaces/${WS_A}`, { name: 'Renamed' }],
    ['patch', `/workspaces/${WS_A}/members/${OTHER_USER}`, { role: 'viewer' }],
    ['post', `/workspaces/${WS_A}/invites`, { role: 'member' }],
  ];
  const reads: string[] = [
    '/meetings',
    `/meetings/${MEETING}`,
    `/meetings/${MEETING}/transcript`,
    `/meetings/${MEETING}/results`,
    '/tasks',
    '/tasks/summary',
    '/dashboard/summary',
    '/trello/recent',
  ];

  describe('isolation between workspaces', () => {
    it.each(reads)(
      'a member of A gets 403 on GET %s of workspace B',
      async (path) => {
        await call('user-manager', 'get', path, WS_B).expect(403);
        noServiceCalled();
      },
    );

    it('a member of A gets 403 on the members of workspace B', async () => {
      await call(
        'user-manager',
        'get',
        `/workspaces/${WS_B}/members`,
        null,
      ).expect(403);
      expect(workspaces.members).not.toHaveBeenCalled();
    });

    it('403 without X-Workspace-Id, or with one that is not a uuid', async () => {
      await call('user-manager', 'get', '/meetings', null).expect(403);
      await call('user-manager', 'get', '/meetings', 'not-a-uuid').expect(403);
      noServiceCalled();
    });

    it('queries are scoped to the workspace of the header', async () => {
      await call('user-b', 'get', '/meetings', WS_B).expect(200);
      expect(meetings.findAll).toHaveBeenCalledWith(WS_B);
      await call('user-b', 'get', '/dashboard/summary', WS_B).expect(200);
      expect(dashboard.summary).toHaveBeenCalledWith(WS_B);
      await call('user-b', 'get', '/tasks', WS_B).expect(200);
      expect(tasks.findAll).toHaveBeenCalledWith(
        WS_B,
        expect.any(Object),
        expect.any(Date),
        'user-b',
      );
    });
  });

  describe('manager (project manager)', () => {
    it.each(managerOnlyWrites)('can %s %s', async (method, path, body) => {
      const response = await call('user-manager', method, path, WS_A, body);
      expect(response.status).toBeLessThan(300);
    });

    it.each(workspaceAdmin)('can %s %s', async (method, path, body) => {
      const response = await call('user-manager', method, path, null, body);
      expect(response.status).toBeLessThan(300);
    });
  });

  describe.each(['user-member', 'user-viewer'])('%s', (user) => {
    it.each(reads)('reads GET %s', async (path) => {
      await call(user, 'get', path).expect(200);
    });

    it('reads the members', async () => {
      await call(user, 'get', `/workspaces/${WS_A}/members`, null).expect(200);
    });

    it.each(managerOnlyWrites)(
      'gets 403 on %s %s',
      async (method, path, body) => {
        const response = await call(user, method, path, WS_A, body);
        expect(response.status).toBe(403);
        expect(response.body.message).toBe(
          'Only the project manager can do this.',
        );
        noServiceCalled();
      },
    );

    it.each(managerOnlyReads)(
      'gets 403 on %s %s (Trello settings)',
      async (method, path) => {
        await call(user, method, path).expect(403);
        noServiceCalled();
      },
    );

    it.each(workspaceAdmin)('gets 403 on %s %s', async (method, path, body) => {
      await call(user, method, path, null, body).expect(403);
      expect(workspaces.rename).not.toHaveBeenCalled();
      expect(workspaces.updateRole).not.toHaveBeenCalled();
      expect(workspaces.createInvite).not.toHaveBeenCalled();
    });

    it('can update their name, always on their own account', async () => {
      await call(user, 'patch', '/users/me', null, {
        name: '  Ada Lovelace ',
        id: 'someone-else',
        userId: 'someone-else',
      }).expect(200);
      expect(users.updateProfile).toHaveBeenCalledWith(user, {
        name: 'Ada Lovelace',
      });
    });

    it.each([[''], ['  '], ['A'], ['x'.repeat(61)], [null]])(
      'gets 400 for the name %p',
      async (name) => {
        await call(user, 'patch', '/users/me', null, { name }).expect(400);
        expect(users.updateProfile).not.toHaveBeenCalled();
      },
    );

    it('can update their job title (no workspace needed)', async () => {
      await call(user, 'patch', '/users/me', null, {
        jobTitle: 'Designer',
      }).expect(200);
      expect(users.updateProfile).toHaveBeenCalledWith(user, {
        jobTitle: 'Designer',
      });
    });
  });

  it('a member reaches the task service with their role (own-task check is there)', async () => {
    await call('user-member', 'patch', `/tasks/${TASK}`, WS_A, {
      status: 'done',
    }).expect(200);
    expect(tasks.update).toHaveBeenCalledWith(
      WS_A,
      TASK,
      expect.objectContaining({ status: 'done' }),
      { userId: 'user-member', role: 'member' },
    );
  });

  it('a viewer gets 403 on a task status change, before the service', async () => {
    await call('user-viewer', 'patch', `/tasks/${TASK}`, WS_A, {
      status: 'done',
    }).expect(403);
    expect(tasks.update).not.toHaveBeenCalled();
  });

  it('anyone can leave (remove themself); the service checks the rest', async () => {
    await call(
      'user-viewer',
      'delete',
      `/workspaces/${WS_A}/members/${OTHER_USER}`,
      null,
    ).expect(204);
    expect(workspaces.removeMember).toHaveBeenCalledWith(
      { workspaceId: WS_A, role: 'viewer' },
      'user-viewer',
      OTHER_USER,
    );
  });

  it('GET /invites/:token is public, accepting needs a session', async () => {
    const token = 'a'.repeat(43);
    await request(app.getHttpServer()).get(`/invites/${token}`).expect(200);
    await request(app.getHttpServer())
      .post(`/invites/${token}/accept`)
      .expect(403);
    await call('user-viewer', 'post', `/invites/${token}/accept`, null).expect(
      200,
    );
    expect(workspaces.acceptInvite).toHaveBeenCalledTimes(1);
  });
});
