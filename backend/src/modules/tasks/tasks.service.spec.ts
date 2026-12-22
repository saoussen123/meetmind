import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ILike, In, IsNull, LessThan } from 'typeorm';
import { Meeting } from '../meetings/meeting.entity';
import { WorkspacesService } from '../workspaces/workspaces.service';
import { Task } from './task.entity';
import { compareTasks, isOverdue, TasksService } from './tasks.service';

describe('TasksService', () => {
  let tasksService: TasksService;
  const repository = {
    find: jest.fn(),
    findOne: jest.fn(),
    count: jest.fn(),
    save: jest.fn(),
  };

  const ME = 'user-me';
  const WS = 'workspace-a';
  const MANAGER = { userId: ME, role: 'manager' as const };
  const workspaces = { directory: jest.fn() };
  // Monday 7 December 2026, 21:00 local time
  const NOW = new Date(2026, 11, 7, 21, 0);
  const TODAY = '2026-12-07';
  const APPROVED = In(['todo', 'in_progress', 'done']);
  const mine = { workspaceId: WS };

  const meeting = {
    id: 'meeting-1',
    title: 'Launch sync',
    meetingDate: '2026-12-01',
    startedAt: null,
    createdAt: new Date('2026-11-30T10:00:00Z'),
  } as unknown as Meeting;

  let created = 0;
  const task = (overrides: Partial<Task> = {}): Task =>
    ({
      id: `task-${++created}`,
      title: 'A task',
      description: null,
      assigneeName: null,
      assigneeEmail: null,
      dueDate: null,
      status: 'todo',
      sourceQuote: 'Someone said it.',
      createdAt: new Date(2026, 11, 1, 9, created),
      meetingId: meeting.id,
      meeting,
      ...overrides,
    }) as Task;

  beforeEach(async () => {
    jest.resetAllMocks();
    repository.find.mockResolvedValue([]);
    repository.count.mockResolvedValue(0);
    repository.save.mockImplementation((t: Task) => Promise.resolve(t));
    workspaces.directory.mockResolvedValue([]);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TasksService,
        { provide: getRepositoryToken(Task), useValue: repository },
        { provide: WorkspacesService, useValue: workspaces },
      ],
    }).compile();

    tasksService = module.get(TasksService);
  });

  describe('isOverdue', () => {
    it('is true for a due date before today that is not done', () => {
      expect(isOverdue({ dueDate: '2026-12-06', status: 'todo' }, TODAY)).toBe(
        true,
      );
      expect(
        isOverdue({ dueDate: '2026-12-06', status: 'in_progress' }, TODAY),
      ).toBe(true);
    });

    it('is false for today, a later day, no date, or a done task', () => {
      expect(isOverdue({ dueDate: TODAY, status: 'todo' }, TODAY)).toBe(false);
      expect(isOverdue({ dueDate: '2026-12-08', status: 'todo' }, TODAY)).toBe(
        false,
      );
      expect(isOverdue({ dueDate: null, status: 'todo' }, TODAY)).toBe(false);
      expect(isOverdue({ dueDate: '2026-12-01', status: 'done' }, TODAY)).toBe(
        false,
      );
    });
  });

  describe('findAll', () => {
    it('returns only the approved tasks of the active workspace', async () => {
      await tasksService.findAll(WS, {}, NOW);

      expect(repository.find).toHaveBeenCalledWith({
        where: [{ ...mine, status: APPROVED }],
        relations: { meeting: true },
      });
    });

    it('filters by status, meeting and title (wildcards escaped)', async () => {
      await tasksService.findAll(
        WS,
        { status: 'in_progress', meetingId: 'meeting-1', search: '50%_off' },
        NOW,
      );

      expect(repository.find).toHaveBeenCalledWith({
        where: [
          {
            ...mine,
            status: In(['in_progress']),
            meetingId: 'meeting-1',
            title: ILike('%50\\%\\_off%'),
          },
        ],
        relations: { meeting: true },
      });
    });

    it('matches the assignee by name or by email', async () => {
      await tasksService.findAll(WS, { assignee: 'adam@example.com' }, NOW);

      const base = { ...mine, status: APPROVED };
      expect(repository.find).toHaveBeenCalledWith({
        where: [
          { ...base, assigneeName: ILike('adam@example.com') },
          { ...base, assigneeEmail: ILike('adam@example.com') },
        ],
        relations: { meeting: true },
      });
    });

    it('"unassigned" means no name and no email', async () => {
      await tasksService.findAll(WS, { assignee: 'Unassigned' }, NOW);

      expect(repository.find).toHaveBeenCalledWith({
        where: [
          {
            ...mine,
            status: APPROVED,
            assigneeName: IsNull(),
            assigneeEmail: IsNull(),
          },
        ],
        relations: { meeting: true },
      });
    });

    it('overdue: due before today and not done', async () => {
      await tasksService.findAll(WS, { overdue: true }, NOW);

      expect(repository.find).toHaveBeenCalledWith({
        where: [
          {
            ...mine,
            status: In(['todo', 'in_progress']),
            dueDate: LessThan(TODAY),
          },
        ],
        relations: { meeting: true },
      });
    });

    it('overdue + done returns nothing without a query', async () => {
      await expect(
        tasksService.findAll(WS, { overdue: true, status: 'done' }, NOW),
      ).resolves.toEqual([]);
      expect(repository.find).not.toHaveBeenCalled();
    });

    it('sorts overdue first, then by due date (no date last), then oldest first', async () => {
      const noDateOld = task({ title: 'no date, old' });
      const later = task({ title: 'later', dueDate: '2026-12-20' });
      const soon = task({ title: 'soon', dueDate: '2026-12-08' });
      const doneInPast = task({
        title: 'done in the past',
        dueDate: '2026-12-01',
        status: 'done',
      });
      const overdue = task({ title: 'overdue', dueDate: '2026-12-05' });
      const noDateNew = task({ title: 'no date, new' });
      repository.find.mockResolvedValue([
        noDateNew,
        later,
        soon,
        doneInPast,
        noDateOld,
        overdue,
      ]);

      const result = await tasksService.findAll(WS, {}, NOW);

      expect(result.map((t) => t.title)).toEqual([
        'overdue',
        'done in the past',
        'soon',
        'later',
        'no date, old',
        'no date, new',
      ]);
    });

    it('returns the meeting id, title and display date with each task', async () => {
      repository.find.mockResolvedValue([
        task({ id: 't1', title: 'Send the mockups' }),
      ]);

      const [view] = await tasksService.findAll(WS, {}, NOW);

      expect(view).toMatchObject({
        id: 't1',
        title: 'Send the mockups',
        sourceQuote: 'Someone said it.',
        meeting: { id: 'meeting-1', title: 'Launch sync', date: '2026-12-01' },
      });
      expect(view).not.toHaveProperty('position');
    });

    it('uses the recording start when the meeting has no planned day', async () => {
      const startedAt = new Date('2026-12-02T14:00:00Z');
      repository.find.mockResolvedValue([
        task({
          meeting: {
            id: meeting.id,
            title: meeting.title,
            meetingDate: null,
            startedAt,
            createdAt: meeting.createdAt,
          } as Meeting,
        }),
      ]);

      const [view] = await tasksService.findAll(WS, {}, NOW);

      expect(view.meeting.date).toBe(startedAt.toISOString());
    });
  });

  it('compareTasks keeps the creation order for equal due dates', () => {
    const a = task({ dueDate: '2026-12-10' });
    const b = task({ dueDate: '2026-12-10' });
    expect([b, a].sort(compareTasks(TODAY))).toEqual([a, b]);
  });

  describe('summary', () => {
    it('counts the workspace tasks per status and the overdue ones', async () => {
      repository.count
        .mockResolvedValueOnce(4)
        .mockResolvedValueOnce(2)
        .mockResolvedValueOnce(7)
        .mockResolvedValueOnce(1);

      await expect(tasksService.summary(WS, NOW)).resolves.toEqual({
        todo: 4,
        inProgress: 2,
        done: 7,
        overdue: 1,
      });
      expect(repository.count).toHaveBeenCalledWith({
        where: { ...mine, status: 'todo' },
      });
      expect(repository.count).toHaveBeenCalledWith({
        where: { ...mine, status: 'in_progress' },
      });
      expect(repository.count).toHaveBeenCalledWith({
        where: { ...mine, status: 'done' },
      });
      expect(repository.count).toHaveBeenCalledWith({
        where: {
          ...mine,
          status: In(['todo', 'in_progress']),
          dueDate: LessThan(TODAY),
        },
      });
    });
  });

  describe('update', () => {
    it('looks the task up in the active workspace only', async () => {
      repository.findOne.mockResolvedValue(null);

      await expect(
        tasksService.update(WS, 'task-x', { status: 'done' }, MANAGER),
      ).rejects.toThrow(NotFoundException);
      expect(repository.findOne).toHaveBeenCalledWith({
        where: { id: 'task-x', workspaceId: WS },
        relations: { meeting: true },
      });
      expect(repository.save).not.toHaveBeenCalled();
    });

    it.each(['proposed', 'rejected'] as const)(
      'refuses to change a %s task (400)',
      async (status) => {
        repository.findOne.mockResolvedValue(task({ status }));

        await expect(
          tasksService.update(WS, 'task-x', { status: 'done' }, MANAGER),
        ).rejects.toThrow(BadRequestException);
        expect(repository.save).not.toHaveBeenCalled();
      },
    );

    it('refuses an empty change (400)', async () => {
      repository.findOne.mockResolvedValue(task());

      await expect(
        tasksService.update(WS, 'task-x', { title: undefined }, MANAGER),
      ).rejects.toThrow('Nothing to update.');
    });

    it('changes the status only', async () => {
      const existing = task({ title: 'Keep me', assigneeName: 'Adam' });
      repository.findOne.mockResolvedValue(existing);

      const view = await tasksService.update(
        WS,
        existing.id,
        {
          status: 'in_progress',
        },
        MANAGER,
      );

      expect(view).toMatchObject({
        status: 'in_progress',
        title: 'Keep me',
        assigneeName: 'Adam',
      });
    });

    it('changes the editable fields and clears with null', async () => {
      const existing = task({ assigneeName: 'Adam', dueDate: '2026-12-11' });
      repository.findOne.mockResolvedValue(existing);

      const view = await tasksService.update(
        WS,
        existing.id,
        {
          title: 'Send the final mockups',
          assigneeName: null,
          assigneeEmail: 'feriel@example.com',
          dueDate: null,
        },
        MANAGER,
      );

      expect(repository.save).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Send the final mockups',
          assigneeName: null,
          assigneeEmail: 'feriel@example.com',
          dueDate: null,
          status: 'todo',
        }),
      );
      expect(view.meeting.id).toBe('meeting-1');
    });

    it('links a new assignee to the matching workspace member', async () => {
      const existing = task({ assigneeName: 'Adam' });
      repository.findOne.mockResolvedValue(existing);
      workspaces.directory.mockResolvedValue([
        {
          userId: 'user-feriel',
          name: 'Férièl Aouida',
          email: 'feriel@example.com',
        },
      ]);

      const view = await tasksService.update(
        WS,
        existing.id,
        { assigneeName: 'feriel' },
        MANAGER,
      );

      expect(workspaces.directory).toHaveBeenCalledWith(WS);
      expect(view.assigneeUserId).toBe('user-feriel');
    });
  });

  // ===== Roles =====
  describe('update by a member', () => {
    const MEMBER = { userId: 'user-member', role: 'member' as const };

    it('changes the status of a task assigned to them', async () => {
      repository.findOne.mockResolvedValue(
        task({ assigneeUserId: 'user-member' }),
      );

      const view = await tasksService.update(
        WS,
        'task-x',
        { status: 'done' },
        MEMBER,
      );

      expect(view.status).toBe('done');
      expect(repository.save).toHaveBeenCalled();
    });

    it("cannot change the status of someone else's task (403)", async () => {
      repository.findOne.mockResolvedValue(
        task({ assigneeUserId: 'user-other' }),
      );

      await expect(
        tasksService.update(WS, 'task-x', { status: 'done' }, MEMBER),
      ).rejects.toThrow(ForbiddenException);
      expect(repository.save).not.toHaveBeenCalled();
    });

    it('cannot change an unassigned task (403)', async () => {
      repository.findOne.mockResolvedValue(task({ assigneeUserId: null }));

      await expect(
        tasksService.update(WS, 'task-x', { status: 'done' }, MEMBER),
      ).rejects.toThrow(ForbiddenException);
    });

    it('cannot edit other fields, even of their own task (403)', async () => {
      repository.findOne.mockResolvedValue(
        task({ assigneeUserId: 'user-member' }),
      );

      await expect(
        tasksService.update(
          WS,
          'task-x',
          { status: 'done', title: 'Renamed' },
          MEMBER,
        ),
      ).rejects.toThrow(ForbiddenException);
      expect(repository.save).not.toHaveBeenCalled();
    });
  });

  it('a viewer cannot change any task, even one assigned to them (403)', async () => {
    repository.findOne.mockResolvedValue(task({ assigneeUserId: 'user-v' }));

    await expect(
      tasksService.update(
        WS,
        'task-x',
        { status: 'done' },
        { userId: 'user-v', role: 'viewer' },
      ),
    ).rejects.toThrow(ForbiddenException);
    expect(repository.save).not.toHaveBeenCalled();
  });

  it('"My tasks" lists the tasks assigned to the current user', async () => {
    await tasksService.findAll(WS, { mine: true }, NOW, ME);

    expect(repository.find).toHaveBeenCalledWith({
      where: [{ ...mine, status: APPROVED, assigneeUserId: ME }],
      relations: { meeting: true },
    });
  });
});
