import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { And, LessThan, MoreThanOrEqual } from 'typeorm';
import { Meeting } from '../meetings/meeting.entity';
import { Task } from '../tasks/task.entity';
import {
  DASHBOARD_LIST_LIMIT,
  DashboardService,
  monthStarts,
} from './dashboard.service';

describe('DashboardService', () => {
  let dashboardService: DashboardService;
  const repository = { count: jest.fn(), find: jest.fn() };
  // The grouped count (taskCountsByMeeting); its SQL runs in workspaces.integration.spec
  const taskCounts = {
    select: jest.fn(),
    addSelect: jest.fn(),
    where: jest.fn(),
    andWhere: jest.fn(),
    groupBy: jest.fn(),
    addGroupBy: jest.fn(),
    getRawMany: jest.fn(),
  };
  const tasksRepository = { count: jest.fn(), createQueryBuilder: jest.fn() };

  // The active workspace
  const WS = 'workspace-a';
  // 7 December 2026, 21:00 local time
  const NOW = new Date(2026, 11, 7, 21, 0);
  const meeting = (id: string, overrides: Partial<Meeting> = {}): Meeting =>
    ({ id, title: `Meeting ${id}`, workspaceId: WS, ...overrides }) as Meeting;

  beforeEach(async () => {
    jest.resetAllMocks();
    repository.count.mockResolvedValue(0);
    repository.find.mockResolvedValue([]);
    tasksRepository.count.mockResolvedValue(0);
    tasksRepository.createQueryBuilder.mockReturnValue(taskCounts);
    for (const step of Object.values(taskCounts)) step.mockReturnThis();
    taskCounts.getRawMany.mockResolvedValue([]);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DashboardService,
        { provide: getRepositoryToken(Meeting), useValue: repository },
        { provide: getRepositoryToken(Task), useValue: tasksRepository },
      ],
    }).compile();

    dashboardService = module.get(DashboardService);
  });

  describe('monthStarts', () => {
    it('returns the first day of this month and of the previous one', () => {
      expect(monthStarts(NOW)).toEqual({
        thisMonth: new Date(2026, 11, 1),
        lastMonth: new Date(2026, 10, 1),
      });
    });

    it('goes back to December of the previous year in January', () => {
      expect(monthStarts(new Date(2027, 0, 15, 9, 30))).toEqual({
        thisMonth: new Date(2027, 0, 1),
        lastMonth: new Date(2026, 11, 1),
      });
    });
  });

  it('counts only the current user meetings created this month', async () => {
    await dashboardService.summary(WS, NOW);

    expect(repository.count).toHaveBeenCalledWith({
      where: {
        workspaceId: WS,
        createdAt: MoreThanOrEqual(new Date(2026, 11, 1)),
      },
    });
  });

  it('counts only the current user meetings created last month', async () => {
    await dashboardService.summary(WS, NOW);

    expect(repository.count).toHaveBeenCalledWith({
      where: {
        workspaceId: WS,
        createdAt: And(
          MoreThanOrEqual(new Date(2026, 10, 1)),
          LessThan(new Date(2026, 11, 1)),
        ),
      },
    });
  });

  it('counts and lists the meetings to review, newest first, at most 5', async () => {
    await dashboardService.summary(WS, NOW);

    expect(repository.count).toHaveBeenCalledWith({
      where: { workspaceId: WS, status: 'to_review' },
    });
    expect(repository.find).toHaveBeenCalledWith({
      where: { workspaceId: WS, status: 'to_review' },
      order: { createdAt: 'DESC' },
      take: DASHBOARD_LIST_LIMIT,
    });
  });

  it('lists the 5 most recent meetings of any status', async () => {
    await dashboardService.summary(WS, NOW);

    expect(DASHBOARD_LIST_LIMIT).toBe(5);
    expect(repository.find).toHaveBeenCalledWith({
      where: { workspaceId: WS },
      order: { createdAt: 'DESC' },
      take: 5,
    });
  });

  it('never queries without the workspace filter', async () => {
    await dashboardService.summary(WS, NOW);

    const calls = [
      ...repository.count.mock.calls,
      ...repository.find.mock.calls,
    ];
    expect(calls).toHaveLength(5);
    for (const [options] of calls as [{ where: { workspaceId: string } }][]) {
      expect(options.where.workspaceId).toBe(WS);
    }
  });

  it('returns the counts and lists in the summary shape', async () => {
    const review = [meeting('r1', { status: 'to_review' })];
    const recent = [meeting('m3'), meeting('m2'), meeting('m1')];
    // Same order as the queries: this month, last month, to review
    repository.count
      .mockResolvedValueOnce(4)
      .mockResolvedValueOnce(2)
      .mockResolvedValueOnce(1);
    repository.find.mockImplementation((options: { where: object }) =>
      Promise.resolve('status' in options.where ? review : recent),
    );

    tasksRepository.count.mockResolvedValue(7);
    taskCounts.getRawMany.mockResolvedValue([
      { meetingId: 'r1', status: 'proposed', count: 2 },
      { meetingId: 'r1', status: 'todo', count: 5 }, // to_review: only the proposed ones count
      { meetingId: 'm3', status: 'todo', count: 1 },
      { meetingId: 'm3', status: 'done', count: 3 },
    ]);

    await expect(dashboardService.summary(WS, NOW)).resolves.toEqual({
      tasksToValidate: 7,
      meetingsThisMonth: 4,
      meetingsLastMonth: 2,
      toReviewCount: 1,
      needsReview: [
        expect.objectContaining({ id: review[0].id, taskCount: 2 }),
      ],
      recentMeetings: [
        expect.objectContaining({ id: recent[0].id, taskCount: 4 }),
        expect.objectContaining({ id: recent[1].id, taskCount: 0 }),
        expect.objectContaining({ id: recent[2].id, taskCount: 0 }),
      ],
    });
  });

  it("counts the proposed tasks of the current user's meetings (tasks to validate)", async () => {
    await dashboardService.summary(WS, NOW);

    expect(tasksRepository.count).toHaveBeenCalledWith({
      where: { status: 'proposed', workspaceId: WS },
    });
  });
});
