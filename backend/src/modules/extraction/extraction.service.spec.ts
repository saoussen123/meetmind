import {
  BadRequestException,
  ConflictException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getDataSourceToken, getRepositoryToken } from '@nestjs/typeorm';
import { In } from 'typeorm';
import {
  AiClientService,
  AiExtractionError,
  AiServiceUnavailableError,
} from '../ai-client/ai-client.service';
import { Meeting } from '../meetings/meeting.entity';
import { MeetingsService } from '../meetings/meetings.service';
import { TranscriptsService } from '../meetings/transcripts.service';
import { Task } from '../tasks/task.entity';
import { TaskNotificationsService } from '../mail/task-notifications.service';
import { NotificationsService } from '../notifications/notifications.service';
import { TrelloService } from '../trello/trello.service';
import { WorkspacesService } from '../workspaces/workspaces.service';
import { Decision } from './decision.entity';
import { EXTRACTION_ERRORS, ExtractionService } from './extraction.service';

describe('ExtractionService', () => {
  let service: ExtractionService;

  const ME = 'user-me';
  const WS = 'workspace-a';
  const MEETING_ID = '7f8c2a1e-1b2c-4d5e-8f90-123456789abc';
  const T0 = '11111111-1111-4111-8111-111111111111';
  const T1 = '22222222-2222-4222-8222-222222222222';
  const T2 = '33333333-3333-4333-8333-333333333333';

  const meeting = (overrides: Partial<Meeting> = {}): Meeting =>
    ({
      id: MEETING_ID,
      title: 'Sprint planning',
      status: 'processing',
      language: 'fr',
      meetingDate: '2026-12-07',
      participants: [{ name: 'Adam' }],
      startedAt: new Date('2026-12-07T09:00:00Z'),
      createdAt: new Date('2026-12-07T08:00:00Z'),
      summary: null,
      errorMessage: null,
      workspaceId: WS,
      createdById: ME,
      ...overrides,
    }) as Meeting;

  const task = (id: string, position: number): Task =>
    ({
      id,
      meetingId: MEETING_ID,
      position,
      title: `Task ${position}`,
      description: null,
      assigneeName: null,
      assigneeEmail: null,
      dueDate: null,
      sourceQuote: `Quote ${position}`,
      status: 'proposed',
    }) as Task;

  const aiTask = (title: string) => ({
    title,
    description: null,
    assigneeName: null,
    assigneeEmail: null,
    dueDate: null,
    sourceQuote: `${title}.`,
  });

  const meetingsService = { findOne: jest.fn() };
  const transcriptsService = { findForMeeting: jest.fn() };
  const aiClient = { extract: jest.fn(), resume: jest.fn() };
  const trelloService = { sendApprovedTasks: jest.fn() };
  const notifications = { prepare: jest.fn(), notifyMeeting: jest.fn() };
  const workspaces = { directory: jest.fn() };
  const notificationFeed = {
    meetingReady: jest.fn(),
    tasksAssigned: jest.fn(),
  };
  const queued = { status: 'queued', recipients: 1, missingEmail: [] };
  const meetingsRepository = { update: jest.fn(), findOneByOrFail: jest.fn() };
  const decisionsRepository = { find: jest.fn() };
  const tasksRepository = { find: jest.fn() };
  const manager = { delete: jest.fn(), insert: jest.fn(), update: jest.fn() };
  const dataSource = {
    transaction: jest.fn((work: (m: typeof manager) => Promise<unknown>) =>
      work(manager),
    ),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    transcriptsService.findForMeeting.mockResolvedValue([
      { speaker: 'S1', text: 'Adam, envoie les maquettes.', startTime: 0 },
    ]);
    decisionsRepository.find.mockResolvedValue([]);
    tasksRepository.find.mockResolvedValue([]);
    notifications.prepare.mockResolvedValue(queued);
    notifications.notifyMeeting.mockResolvedValue({ sent: 1, failed: 0 });
    workspaces.directory.mockResolvedValue([]);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ExtractionService,
        { provide: MeetingsService, useValue: meetingsService },
        { provide: TranscriptsService, useValue: transcriptsService },
        { provide: AiClientService, useValue: aiClient },
        { provide: TrelloService, useValue: trelloService },
        { provide: TaskNotificationsService, useValue: notifications },
        { provide: WorkspacesService, useValue: workspaces },
        { provide: NotificationsService, useValue: notificationFeed },
        { provide: getRepositoryToken(Meeting), useValue: meetingsRepository },
        {
          provide: getRepositoryToken(Decision),
          useValue: decisionsRepository,
        },
        { provide: getRepositoryToken(Task), useValue: tasksRepository },
        { provide: getDataSourceToken(), useValue: dataSource },
      ],
    }).compile();

    service = module.get(ExtractionService);
  });

  describe('run (after the recording stops)', () => {
    beforeEach(() =>
      meetingsRepository.findOneByOrFail.mockResolvedValue(meeting()),
    );

    it('sends the transcript with the language, date and participants', async () => {
      aiClient.extract.mockResolvedValue({
        summary: 'S',
        decisions: [],
        tasks: [],
      });

      await service.run(MEETING_ID);

      expect(aiClient.extract).toHaveBeenCalledWith({
        meetingId: MEETING_ID,
        language: 'fr',
        meetingDate: '2026-12-07',
        meetingStartedAt: '2026-12-07T09:00:00.000Z',
        timezone: 'Africa/Tunis',
        participants: ['Adam'],
        transcript: [
          { speaker: 'S1', text: 'Adam, envoie les maquettes.', startTime: 0 },
        ],
      });
    });

    it('saves a due date before the meeting (wrong year) as null, keeps a plausible one', async () => {
      aiClient.extract.mockResolvedValue({
        summary: 'S',
        decisions: [],
        tasks: [
          { ...aiTask('Wrong year'), dueDate: '2016-12-11' },
          { ...aiTask('Next Friday'), dueDate: '2026-12-11' },
          { ...aiTask('Too far'), dueDate: '2028-01-01' },
        ],
      });

      await service.run(MEETING_ID);

      expect(manager.insert).toHaveBeenCalledWith(Task, [
        expect.objectContaining({ title: 'Wrong year', dueDate: null }),
        expect.objectContaining({
          title: 'Next Friday',
          dueDate: '2026-12-11',
        }),
        expect.objectContaining({ title: 'Too far', dueDate: null }),
      ]);
    });

    it('saves the summary, the decisions and the proposed tasks, then → to_review', async () => {
      aiClient.extract.mockResolvedValue({
        summary: 'Résumé',
        decisions: [{ text: 'Lancer le 15', sourceQuote: 'On lance le 15.' }],
        tasks: [aiTask('Envoyer les maquettes'), aiTask('Tester')],
      });

      await service.run(MEETING_ID);

      // A re-run replaces the previous results
      expect(manager.delete).toHaveBeenCalledWith(Decision, {
        meetingId: MEETING_ID,
      });
      expect(manager.delete).toHaveBeenCalledWith(Task, {
        meetingId: MEETING_ID,
      });
      expect(manager.insert).toHaveBeenCalledWith(Decision, [
        expect.objectContaining({ position: 0, text: 'Lancer le 15' }),
      ]);
      expect(manager.insert).toHaveBeenCalledWith(Task, [
        expect.objectContaining({
          position: 0,
          // Always the meeting's workspace
          workspaceId: WS,
          title: 'Envoyer les maquettes',
          status: 'proposed',
        }),
        expect.objectContaining({ position: 1, title: 'Tester' }),
      ]);
      expect(manager.update).toHaveBeenCalledWith(Meeting, MEETING_ID, {
        summary: 'Résumé',
        status: 'to_review',
        errorMessage: null,
      });
      // The project managers' bell
      expect(notificationFeed.meetingReady).toHaveBeenCalledWith(
        WS,
        expect.objectContaining({ id: MEETING_ID, title: 'Sprint planning' }),
      );
    });

    it.each([
      [
        'the AI output is invalid',
        new AiExtractionError('llm_failed', 'x'),
        EXTRACTION_ERRORS.failed,
      ],
      [
        'the transcript is empty',
        new AiExtractionError('empty_transcript', 'x'),
        EXTRACTION_ERRORS.empty,
      ],
      [
        'the ai-service is down',
        new AiServiceUnavailableError('down'),
        EXTRACTION_ERRORS.unavailable,
      ],
      [
        'the ai-service has no Gemini key',
        new AiExtractionError('not_configured', 'x'),
        EXTRACTION_ERRORS.unavailable,
      ],
      [
        'the ai-service timed out',
        new AiExtractionError('timeout', 'x'),
        EXTRACTION_ERRORS.failed,
      ],
    ])(
      'failure (%s) → error with a readable message, nothing saved',
      async (_case, error, message) => {
        aiClient.extract.mockRejectedValue(error);

        await expect(service.run(MEETING_ID)).resolves.toBeUndefined();

        expect(meetingsRepository.update).toHaveBeenCalledWith(MEETING_ID, {
          status: 'error',
          errorMessage: message,
        });
        expect(dataSource.transaction).not.toHaveBeenCalled();
        expect(notificationFeed.meetingReady).not.toHaveBeenCalled();
      },
    );

    it('runs only once at a time for the same meeting', async () => {
      let finish: (value: unknown) => void = () => undefined;
      aiClient.extract.mockReturnValue(
        new Promise((resolve) => (finish = resolve)),
      );

      const first = service.run(MEETING_ID);
      await service.run(MEETING_ID); // returns at once
      finish({ summary: 'S', decisions: [], tasks: [] });
      await first;

      expect(aiClient.extract).toHaveBeenCalledTimes(1);
    });
  });

  describe('requestExtraction (POST /meetings/:id/extract)', () => {
    it("refuses another workspace's meeting (404)", async () => {
      meetingsService.findOne.mockRejectedValue(new NotFoundException());

      await expect(
        service.requestExtraction('workspace-b', MEETING_ID),
      ).rejects.toThrow(NotFoundException);
      expect(aiClient.extract).not.toHaveBeenCalled();
    });

    it.each(['draft', 'recording', 'to_review', 'done'] as const)(
      'refuses a %s meeting (409)',
      async (status) => {
        meetingsService.findOne.mockResolvedValue(meeting({ status }));

        await expect(service.requestExtraction(WS, MEETING_ID)).rejects.toThrow(
          ConflictException,
        );
      },
    );

    it('refuses a meeting without transcript (400)', async () => {
      meetingsService.findOne.mockResolvedValue(meeting({ status: 'error' }));
      transcriptsService.findForMeeting.mockResolvedValue([]);

      await expect(service.requestExtraction(WS, MEETING_ID)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('restarts a failed extraction: → processing, then runs in the background', async () => {
      meetingsService.findOne.mockResolvedValue(
        meeting({ status: 'error', errorMessage: EXTRACTION_ERRORS.failed }),
      );
      meetingsRepository.findOneByOrFail.mockResolvedValue(meeting());
      aiClient.extract.mockResolvedValue({
        summary: 'S',
        decisions: [],
        tasks: [],
      });

      const result = await service.requestExtraction(WS, MEETING_ID);

      expect(result.status).toBe('processing');
      expect(meetingsRepository.update).toHaveBeenCalledWith(MEETING_ID, {
        status: 'processing',
        errorMessage: null,
      });
      await new Promise((resolve) => setImmediate(resolve));
      expect(aiClient.extract).toHaveBeenCalled();
    });
  });

  describe('review (POST /meetings/:id/review)', () => {
    const proposed = [task(T0, 0), task(T1, 1), task(T2, 2)];

    beforeEach(() => {
      meetingsService.findOne.mockResolvedValue(
        meeting({ status: 'to_review' }),
      );
      tasksRepository.find.mockResolvedValue(proposed);
    });

    it("refuses another workspace's meeting (404)", async () => {
      meetingsService.findOne.mockRejectedValue(new NotFoundException());

      await expect(
        service.review('workspace-b', ME, MEETING_ID, { tasks: [] }),
      ).rejects.toThrow(NotFoundException);
      expect(aiClient.resume).not.toHaveBeenCalled();
    });

    it.each(['processing', 'done', 'error'] as const)(
      'refuses a %s meeting (409)',
      async (status) => {
        meetingsService.findOne.mockResolvedValue(meeting({ status }));

        await expect(
          service.review(WS, ME, MEETING_ID, { tasks: [] }),
        ).rejects.toThrow(ConflictException);
        expect(aiClient.resume).not.toHaveBeenCalled();
      },
    );

    it('refuses a review where a proposed task has no action (400)', async () => {
      await expect(
        service.review(WS, ME, MEETING_ID, {
          tasks: [
            { id: T0, action: 'approve' },
            { id: T1, action: 'reject' },
          ],
        }),
      ).rejects.toThrow(
        new BadRequestException(
          'Every proposed task needs an action (approve, edit or reject).',
        ),
      );
      expect(aiClient.resume).not.toHaveBeenCalled();
    });

    it('refuses an unknown or a duplicated task (400)', async () => {
      await expect(
        service.review(WS, ME, MEETING_ID, {
          tasks: [
            { id: T0, action: 'approve' },
            { id: T1, action: 'approve' },
            { id: '44444444-4444-4444-8444-444444444444', action: 'approve' },
          ],
        }),
      ).rejects.toThrow(BadRequestException);
      await expect(
        service.review(WS, ME, MEETING_ID, {
          tasks: [
            { id: T0, action: 'approve' },
            { id: T0, action: 'reject' },
            { id: T1, action: 'approve' },
          ],
        }),
      ).rejects.toThrow(BadRequestException);
      expect(aiClient.resume).not.toHaveBeenCalled();
    });

    it('resumes the graph with positions, then approved → todo, rejected → rejected, meeting → done', async () => {
      aiClient.resume.mockResolvedValue({
        summary: 'S',
        decisions: [],
        approved: [
          { ...aiTask('Task 0'), index: 0 },
          { ...aiTask('Edited'), assigneeName: 'Adam', index: 1 },
        ],
        rejected: [2],
      });

      await service.review(WS, ME, MEETING_ID, {
        tasks: [
          { id: T2, action: 'reject', title: 'ignored without edit' },
          { id: T0, action: 'approve' },
          { id: T1, action: 'edit', title: 'Edited', assigneeName: 'Adam' },
        ],
      });

      // Edited fields only go with "edit"
      expect(aiClient.resume).toHaveBeenCalledWith(MEETING_ID, [
        { index: 2, action: 'reject' },
        { index: 0, action: 'approve' },
        { index: 1, action: 'edit', title: 'Edited', assigneeName: 'Adam' },
      ]);
      expect(manager.update).toHaveBeenCalledWith(
        Task,
        T1,
        expect.objectContaining({
          title: 'Edited',
          assigneeName: 'Adam',
          status: 'todo',
        }),
      );
      expect(manager.update).toHaveBeenCalledWith(
        Task,
        T0,
        expect.objectContaining({ status: 'todo' }),
      );
      expect(manager.update).toHaveBeenCalledWith(
        Task,
        { id: In([T2]) },
        { status: 'rejected' },
      );
      expect(manager.update).toHaveBeenCalledWith(Meeting, MEETING_ID, {
        status: 'done',
      });
    });

    it('links each approved assignee to the matching workspace member', async () => {
      workspaces.directory.mockResolvedValue([
        {
          userId: 'user-adam',
          name: 'Adam Ben Ali',
          email: 'adam@example.com',
        },
        {
          userId: 'user-feriel',
          name: 'Férièl Aouida',
          email: 'feriel@example.com',
        },
      ]);
      aiClient.resume.mockResolvedValue({
        summary: 'S',
        decisions: [],
        approved: [
          // First name only, accents and case ignored
          { ...aiTask('Task 0'), assigneeName: 'feriel', index: 0 },
          // By email
          { ...aiTask('Task 1'), assigneeEmail: 'ADAM@example.com', index: 1 },
          // Not a member
          { ...aiTask('Task 2'), assigneeName: 'Nobody', index: 2 },
        ],
        rejected: [],
      });

      await service.review(WS, ME, MEETING_ID, {
        tasks: [
          { id: T0, action: 'approve' },
          { id: T1, action: 'approve' },
          { id: T2, action: 'approve' },
        ],
      });

      expect(workspaces.directory).toHaveBeenCalledWith(WS);
      const assigneeOf = (id: string) =>
        (
          manager.update.mock.calls.find(
            ([entity, target]) => entity === Task && target === id,
          ) as [unknown, unknown, { assigneeUserId: string | null }]
        )[2].assigneeUserId;
      expect(assigneeOf(T0)).toBe('user-feriel');
      expect(assigneeOf(T1)).toBe('user-adam');
      expect(assigneeOf(T2)).toBeNull();
    });

    it("puts the approved tasks in their assignees' bell, after the save", async () => {
      const approvedTasks = [
        Object.assign(task(T0, 0), {
          status: 'todo' as const,
          assigneeUserId: 'user-adam',
        }),
      ];
      aiClient.resume.mockResolvedValue({
        summary: 'S',
        decisions: [],
        approved: [{ ...aiTask('Task 0'), index: 0 }],
        rejected: [1, 2],
      });
      tasksRepository.find
        .mockResolvedValueOnce(proposed)
        .mockResolvedValueOnce(approvedTasks);

      await service.review(WS, ME, MEETING_ID, {
        tasks: [
          { id: T0, action: 'approve' },
          { id: T1, action: 'reject' },
          { id: T2, action: 'reject' },
        ],
      });

      expect(tasksRepository.find).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({
          where: { meetingId: MEETING_ID, status: 'todo' },
        }),
      );
      // ME is the reviewer: NotificationsService leaves them out
      expect(notificationFeed.tasksAssigned).toHaveBeenCalledWith(
        WS,
        approvedTasks,
        ME,
      );
    });

    it('sends the approved tasks to Trello after the save and returns the result', async () => {
      aiClient.resume.mockResolvedValue({
        summary: 'S',
        decisions: [],
        approved: [{ ...aiTask('Task 0'), index: 0 }],
        rejected: [1, 2],
      });
      const sent = {
        connected: true,
        status: 'sent',
        sentCount: 1,
        failedCount: 0,
        boardName: 'Weekly sync – Dec 21',
        boardUrl: 'https://trello.com/b/abc',
        listName: 'To Do',
        error: null,
      };
      trelloService.sendApprovedTasks.mockImplementation(() => {
        // The review is already saved when Trello is called
        expect(dataSource.transaction).toHaveBeenCalled();
        return Promise.resolve(sent);
      });

      const result = await service.review(WS, ME, MEETING_ID, {
        tasks: [
          { id: T0, action: 'approve' },
          { id: T1, action: 'reject' },
          { id: T2, action: 'reject' },
        ],
        newBoardName: 'Weekly sync – Dec 21',
      });

      // The choice is passed on as is: only for this meeting
      expect(trelloService.sendApprovedTasks).toHaveBeenCalledWith(
        MEETING_ID,
        WS,
        ME,
        { trelloTarget: undefined, newBoardName: 'Weekly sync – Dec 21' },
      );
      expect(result.trello).toEqual(sent);
    });

    it('matches each assignee to a participant email (accents, case, first name)', async () => {
      meetingsService.findOne.mockResolvedValue(
        meeting({
          status: 'to_review',
          participants: [
            { name: 'Saoussen Mraihi', email: 'saoussen@example.com' },
            { name: 'Fériel', email: 'feriel@example.com' },
            { name: 'Adam' },
          ],
        }),
      );
      aiClient.resume.mockResolvedValue({
        summary: 'S',
        decisions: [],
        approved: [
          { ...aiTask('A'), assigneeName: 'saoussen', index: 0 },
          { ...aiTask('B'), assigneeName: '  FERIEL ', index: 1 },
          { ...aiTask('C'), assigneeName: 'Adam', index: 2 },
        ],
        rejected: [],
      });

      await service.review(WS, ME, MEETING_ID, {
        tasks: [
          { id: T0, action: 'approve' },
          { id: T1, action: 'approve' },
          { id: T2, action: 'approve' },
        ],
      });

      const emailOf = (id: string) =>
        (
          manager.update.mock.calls.find(
            ([entity, key]) => entity === Task && key === id,
          ) as [unknown, unknown, { assigneeEmail: string | null }]
        )[2].assigneeEmail;
      expect(emailOf(T0)).toBe('saoussen@example.com');
      expect(emailOf(T1)).toBe('feriel@example.com');
      expect(emailOf(T2)).toBeNull(); // Adam has no email
    });

    it('queues the emails after Trello, without waiting for them', async () => {
      aiClient.resume.mockResolvedValue({
        summary: 'S',
        decisions: [],
        approved: [{ ...aiTask('Task 0'), index: 0 }],
        rejected: [1, 2],
      });
      trelloService.sendApprovedTasks.mockResolvedValue({ status: 'sent' });
      // The emails never finish: the review answers anyway
      notifications.notifyMeeting.mockReturnValue(new Promise(() => {}));

      const result = await service.review(WS, ME, MEETING_ID, {
        tasks: [
          { id: T0, action: 'approve' },
          { id: T1, action: 'reject' },
          { id: T2, action: 'reject' },
        ],
      });

      expect(result.notifications).toEqual(queued);
      expect(notifications.notifyMeeting).toHaveBeenCalledWith(
        MEETING_ID,
        WS,
        ME,
      );
      expect(
        trelloService.sendApprovedTasks.mock.invocationCallOrder[0],
      ).toBeLessThan(notifications.notifyMeeting.mock.invocationCallOrder[0]);
    });

    it('still succeeds when the emails fail', async () => {
      aiClient.resume.mockResolvedValue({
        summary: 'S',
        decisions: [],
        approved: [{ ...aiTask('Task 0'), index: 0 }],
        rejected: [1, 2],
      });
      trelloService.sendApprovedTasks.mockResolvedValue({ status: 'sent' });
      notifications.notifyMeeting.mockRejectedValue(new Error('SMTP down'));

      await expect(
        service.review(WS, ME, MEETING_ID, {
          tasks: [
            { id: T0, action: 'approve' },
            { id: T1, action: 'reject' },
            { id: T2, action: 'reject' },
          ],
        }),
      ).resolves.toMatchObject({ notifications: queued });
      expect(manager.update).toHaveBeenCalledWith(Meeting, MEETING_ID, {
        status: 'done',
      });
    });

    it('does not call Trello when the review fails', async () => {
      aiClient.resume.mockRejectedValue(new AiServiceUnavailableError('down'));

      await expect(
        service.review(WS, ME, MEETING_ID, {
          tasks: [
            { id: T0, action: 'approve' },
            { id: T1, action: 'approve' },
            { id: T2, action: 'approve' },
          ],
        }),
      ).rejects.toThrow(ServiceUnavailableException);
      expect(trelloService.sendApprovedTasks).not.toHaveBeenCalled();
      expect(notifications.notifyMeeting).not.toHaveBeenCalled();
    });

    it('changes nothing when the ai-service cannot resume (503)', async () => {
      aiClient.resume.mockRejectedValue(new AiServiceUnavailableError('down'));

      await expect(
        service.review(WS, ME, MEETING_ID, {
          tasks: [
            { id: T0, action: 'approve' },
            { id: T1, action: 'approve' },
            { id: T2, action: 'approve' },
          ],
        }),
      ).rejects.toThrow(ServiceUnavailableException);
      expect(dataSource.transaction).not.toHaveBeenCalled();
    });

    it('explains an expired review session (409)', async () => {
      aiClient.resume.mockRejectedValue(
        new AiExtractionError('no_pending_review', 'x'),
      );

      await expect(
        service.review(WS, ME, MEETING_ID, {
          tasks: [
            { id: T0, action: 'approve' },
            { id: T1, action: 'approve' },
            { id: T2, action: 'approve' },
          ],
        }),
      ).rejects.toThrow(
        new ConflictException(
          'The review session expired. Re-run the extraction.',
        ),
      );
      expect(dataSource.transaction).not.toHaveBeenCalled();
    });
  });
});
