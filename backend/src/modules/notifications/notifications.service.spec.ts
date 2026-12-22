import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { IsNull } from 'typeorm';
import { WorkspaceMember } from '../workspaces/workspace-member.entity';
import { Notification } from './notification.entity';
import {
  NotificationsService,
  workspaceJoinedNotification,
} from './notifications.service';

describe('NotificationsService', () => {
  let service: NotificationsService;

  const WS = 'workspace-a';
  const ME = 'user-me';
  const MEETING_ID = '7f8c2a1e-1b2c-4d5e-8f90-123456789abc';

  const notificationsRepository = {
    find: jest.fn(),
    count: jest.fn(),
    update: jest.fn(),
    insert: jest.fn(),
  };
  const membersRepository = { find: jest.fn() };

  beforeEach(async () => {
    jest.clearAllMocks();
    notificationsRepository.insert.mockResolvedValue(undefined);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        NotificationsService,
        {
          provide: getRepositoryToken(Notification),
          useValue: notificationsRepository,
        },
        {
          provide: getRepositoryToken(WorkspaceMember),
          useValue: membersRepository,
        },
      ],
    }).compile();

    service = module.get(NotificationsService);
  });

  it("feed: the user's 10 latest events of the workspace, newest first, and the unread count", async () => {
    const createdAt = new Date('2026-12-07T09:00:00Z');
    notificationsRepository.find.mockResolvedValue([
      {
        id: 'n1',
        type: 'task_assigned',
        title: 'New task assigned to you: Send the mockups',
        link: '/tasks',
        readAt: null,
        createdAt,
      },
      {
        id: 'n2',
        type: 'workspace_joined',
        title: 'You were added to Design team',
        link: '/dashboard',
        readAt: createdAt,
        createdAt,
      },
    ]);
    notificationsRepository.count.mockResolvedValue(1);

    const feed = await service.feed(ME, WS);

    expect(notificationsRepository.find).toHaveBeenCalledWith({
      where: { userId: ME, workspaceId: WS },
      order: { createdAt: 'DESC' },
      take: 10,
    });
    expect(notificationsRepository.count).toHaveBeenCalledWith({
      where: { userId: ME, workspaceId: WS, readAt: IsNull() },
    });
    expect(feed.unreadCount).toBe(1);
    expect(feed.items.map((n) => [n.id, n.read])).toEqual([
      ['n1', false],
      ['n2', true],
    ]);
  });

  it("markAllRead: only the user's unread events of the workspace", async () => {
    const now = new Date('2026-12-07T10:00:00Z');

    await service.markAllRead(ME, WS, now);

    expect(notificationsRepository.update).toHaveBeenCalledWith(
      { userId: ME, workspaceId: WS, readAt: IsNull() },
      { readAt: now },
    );
  });

  it('meetingReady: one event per project manager of the workspace, linking the review', async () => {
    membersRepository.find.mockResolvedValue([
      { userId: 'pm-1' },
      { userId: 'pm-2' },
    ]);

    await service.meetingReady(WS, {
      id: MEETING_ID,
      title: 'Sprint planning',
    });

    expect(membersRepository.find).toHaveBeenCalledWith({
      where: { workspaceId: WS, role: 'manager' },
    });
    expect(notificationsRepository.insert).toHaveBeenCalledWith(
      ['pm-1', 'pm-2'].map((userId) => ({
        userId,
        workspaceId: WS,
        type: 'meeting_ready',
        title: 'Meeting "Sprint planning" is ready to review',
        link: `/meetings/${MEETING_ID}/review`,
      })),
    );
  });

  it('tasksAssigned: one event per task linked to a member, except the reviewer', async () => {
    await service.tasksAssigned(
      WS,
      [
        { title: 'Send the mockups', assigneeUserId: 'user-adam' },
        { title: 'Not a member', assigneeUserId: null },
        { title: 'My own task', assigneeUserId: ME },
      ],
      ME,
    );

    expect(notificationsRepository.insert).toHaveBeenCalledWith([
      {
        userId: 'user-adam',
        workspaceId: WS,
        type: 'task_assigned',
        title: 'New task assigned to you: Send the mockups',
        link: '/tasks',
      },
    ]);
  });

  it('writes nothing when there is nobody to tell', async () => {
    await service.tasksAssigned(
      WS,
      [{ title: 'Unassigned', assigneeUserId: null }],
      ME,
    );

    expect(notificationsRepository.insert).not.toHaveBeenCalled();
  });

  it('never throws: a failed write does not fail the review or the extraction', async () => {
    membersRepository.find.mockRejectedValue(new Error('connection lost'));

    await expect(
      service.meetingReady(WS, { id: MEETING_ID, title: 'Sprint planning' }),
    ).resolves.toBeUndefined();
  });

  it('workspaceJoinedNotification: "You were added to <workspace>"', () => {
    expect(
      workspaceJoinedNotification(ME, { id: WS, name: 'Design team' }),
    ).toEqual({
      userId: ME,
      workspaceId: WS,
      type: 'workspace_joined',
      title: 'You were added to Design team',
      link: '/dashboard',
    });
  });
});
