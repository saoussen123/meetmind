import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { getMetadataArgsStorage } from 'typeorm';
import { UpdateMeetingDto } from './dto/update-meeting.dto';
import { Task } from '../tasks/task.entity';
import { Meeting } from './meeting.entity';
import { MeetingsService } from './meetings.service';
import { TranscriptSegment } from './transcript-segment.entity';

describe('MeetingsService', () => {
  let meetingsService: MeetingsService;
  const repository = {
    find: jest.fn(),
    findOneBy: jest.fn(),
    findOneByOrFail: jest.fn(),
    create: jest.fn(),
    save: jest.fn(),
    remove: jest.fn(),
    update: jest.fn(),
  };

  // The grouped count of findAll; its SQL runs in workspaces.integration.spec
  const tasksRepository = { createQueryBuilder: jest.fn() };

  const ME = 'user-me';
  // The active workspace: every query is scoped to it
  const WS = 'workspace-a';
  const meeting = (overrides: Partial<Meeting> = {}): Meeting =>
    ({
      id: 'meeting-id',
      title: 'Sprint planning',
      status: 'draft',
      startedAt: null,
      endedAt: null,
      durationSeconds: null,
      workspaceId: WS,
      createdById: ME,
      createdAt: new Date('2026-12-07T10:00:00Z'),
      updatedAt: new Date('2026-12-07T10:00:00Z'),
      ...overrides,
    }) as Meeting;

  beforeEach(async () => {
    jest.resetAllMocks();
    repository.create.mockImplementation((data: Partial<Meeting>) => data);
    repository.save.mockImplementation((data: Partial<Meeting>) =>
      Promise.resolve({ id: 'meeting-id', ...data }),
    );

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MeetingsService,
        { provide: getRepositoryToken(Meeting), useValue: repository },
        { provide: getRepositoryToken(Task), useValue: tasksRepository },
      ],
    }).compile();

    meetingsService = module.get(MeetingsService);
  });

  it('creates a draft meeting in the active workspace, created by the current user', async () => {
    const result = await meetingsService.create(WS, ME, {
      title: 'Weekly sync',
    });

    expect(repository.create).toHaveBeenCalledWith({
      title: 'Weekly sync',
      status: 'draft',
      language: 'en',
      meetingDate: null,
      participants: [],
      workspaceId: WS,
      createdById: ME,
    });
    expect(result).toEqual({
      id: 'meeting-id',
      title: 'Weekly sync',
      status: 'draft',
      language: 'en',
      meetingDate: null,
      participants: [],
      workspaceId: WS,
      createdById: ME,
    });
  });

  it('keeps the spoken language chosen at creation', async () => {
    await meetingsService.create(WS, ME, { title: 'Réunion', language: 'fr' });

    expect(repository.create).toHaveBeenCalledWith(
      expect.objectContaining({ language: 'fr' }),
    );
  });

  it('saves the date and the participants chosen at creation', async () => {
    await meetingsService.create(WS, ME, {
      title: 'Planning',
      meetingDate: '2026-12-10',
      participants: [
        { name: 'Feriel', email: 'feriel@example.com' },
        { name: 'Saoussen' },
      ],
    });

    expect(repository.create).toHaveBeenCalledWith(
      expect.objectContaining({
        meetingDate: '2026-12-10',
        participants: [
          { name: 'Feriel', email: 'feriel@example.com' },
          { name: 'Saoussen' },
        ],
      }),
    );
  });

  it('lists only the active workspace meetings, newest first', async () => {
    const mine = [meeting()];
    repository.find.mockResolvedValue(mine);

    const query = {
      getRawMany: () =>
        Promise.resolve([
          { meetingId: 'meeting-id', status: 'todo', count: 3 },
        ]),
    };
    tasksRepository.createQueryBuilder.mockReturnValue(
      new Proxy(query, {
        // Every builder step (select, where…) returns the builder
        get: (target, key, self: unknown) =>
          key === 'getRawMany' ? target.getRawMany : () => self,
      }),
    );

    await expect(meetingsService.findAll(WS)).resolves.toEqual([
      expect.objectContaining({ id: mine[0].id, taskCount: 3 }),
    ]);
    expect(repository.find).toHaveBeenCalledWith({
      where: { workspaceId: WS },
      order: { createdAt: 'DESC' },
    });
  });

  it('returns a meeting of the active workspace', async () => {
    repository.findOneBy.mockResolvedValue(meeting());

    await expect(meetingsService.findOne(WS, 'meeting-id')).resolves.toEqual(
      meeting(),
    );
    expect(repository.findOneBy).toHaveBeenCalledWith({
      id: 'meeting-id',
      workspaceId: WS,
    });
  });

  // The query is scoped to the workspace, so another workspace's meeting is simply not found
  describe("another workspace's meeting", () => {
    beforeEach(() => repository.findOneBy.mockResolvedValue(null));

    it('is a 404 on get', async () => {
      await expect(
        meetingsService.findOne('workspace-b', 'meeting-id'),
      ).rejects.toThrow(NotFoundException);
    });

    it('is a 404 on update and nothing is saved', async () => {
      await expect(
        meetingsService.update('workspace-b', 'meeting-id', { title: 'New' }),
      ).rejects.toThrow(NotFoundException);
      expect(repository.save).not.toHaveBeenCalled();
    });

    it('is a 404 on delete and nothing is removed', async () => {
      await expect(
        meetingsService.remove('workspace-b', 'meeting-id'),
      ).rejects.toThrow(NotFoundException);
      expect(repository.remove).not.toHaveBeenCalled();
    });
  });

  describe('update', () => {
    it('updates only the fields that are sent', async () => {
      repository.findOneBy.mockResolvedValue(
        meeting({ meetingDate: '2026-12-01', participants: [{ name: 'A' }] }),
      );

      const result = await meetingsService.update(WS, 'meeting-id', {
        title: 'Sprint review',
      });

      expect(result.title).toBe('Sprint review');
      expect(result.meetingDate).toBe('2026-12-01');
      expect(result.participants).toEqual([{ name: 'A' }]);
      expect(result.status).toBe('draft');
    });

    it('updates the date and the participants, and null clears the date', async () => {
      repository.findOneBy.mockResolvedValue(
        meeting({ meetingDate: '2026-12-01', participants: [] }),
      );

      const result = await meetingsService.update(WS, 'meeting-id', {
        meetingDate: null,
        participants: [{ name: 'Feriel' }, { name: 'Saoussen', email: '' }],
      });

      expect(result.meetingDate).toBeNull();
      // Stored as plain objects, an empty email dropped
      expect(result.participants).toEqual([
        { name: 'Feriel' },
        { name: 'Saoussen' },
      ]);
    });

    it('changes the language of a draft', async () => {
      repository.findOneBy.mockResolvedValue(meeting({ language: 'en' }));

      const result = await meetingsService.update(WS, 'meeting-id', {
        language: 'fr',
      });

      expect(result.language).toBe('fr');
    });

    it.each(['recording', 'processing', 'to_review', 'done', 'error'] as const)(
      'refuses to change the language of a %s meeting (400) and saves nothing',
      async (status) => {
        repository.findOneBy.mockResolvedValue(
          meeting({ status, language: 'en' }),
        );

        await expect(
          meetingsService.update(WS, 'meeting-id', {
            title: 'Renamed',
            language: 'fr',
          }),
        ).rejects.toThrow(
          new BadRequestException(
            'The language can only be changed before the recording starts.',
          ),
        );
        expect(repository.save).not.toHaveBeenCalled();
      },
    );

    it('accepts the unchanged language on a processed meeting (the edit form sends every field)', async () => {
      repository.findOneBy.mockResolvedValue(
        meeting({ status: 'processing', language: 'en' }),
      );

      const result = await meetingsService.update(WS, 'meeting-id', {
        title: 'Renamed',
        language: 'en',
      });

      expect(result.title).toBe('Renamed');
    });
  });

  describe('UpdateMeetingDto', () => {
    // Same options as the global ValidationPipe (whitelist + transform)
    const check = async (body: object) => {
      const dto = plainToInstance(UpdateMeetingDto, body);
      const errors = await validate(dto, { whitelist: true });
      return { dto, errors: errors.map((e) => e.property) };
    };

    it('does not accept the status (stripped, never applied)', async () => {
      const { dto, errors } = await check({ title: 'A', status: 'done' });

      expect(errors).toEqual([]);
      expect(dto).not.toHaveProperty('status');
    });

    it('cleans the participants: trimmed, no empty, no duplicates', async () => {
      const { dto, errors } = await check({
        participants: [
          { name: ' Feriel ', email: ' Feriel@example.com ' },
          { name: 'Feriel', email: 'feriel@example.com' },
          { name: 'Saoussen' },
        ],
      });

      expect(errors).toEqual([]);
      expect(dto.participants).toEqual([
        { name: 'Feriel', email: 'feriel@example.com' },
        { name: 'Saoussen' },
      ]);
    });

    it('still accepts plain strings (names or emails): backward compatible', async () => {
      const { dto, errors } = await check({
        participants: [' Feriel ', '', 'Feriel', 'saoussen.mraihi@example.com'],
      });

      expect(errors).toEqual([]);
      expect(dto.participants).toEqual([
        { name: 'Feriel' },
        { name: 'Saoussen Mraihi', email: 'saoussen.mraihi@example.com' },
      ]);
    });

    it('rejects a participant without a name or with an invalid email', async () => {
      expect((await check({ participants: [{ name: '  ' }] })).errors).toEqual([
        'participants',
      ]);
      expect(
        (await check({ participants: [{ name: 'Adam', email: 'adam@' }] }))
          .errors,
      ).toEqual(['participants']);
      expect((await check({ participants: [42] })).errors).toEqual([
        'participants',
      ]);
    });

    it('rejects an invalid date, an empty title and a non-list of participants', async () => {
      const { errors } = await check({
        title: '   ',
        meetingDate: '2026-02-30',
        participants: 'Feriel',
      });

      expect(errors.sort()).toEqual(['meetingDate', 'participants', 'title']);
    });

    it('accepts a YYYY-MM-DD date and null', async () => {
      expect((await check({ meetingDate: '2026-12-10' })).errors).toEqual([]);
      expect((await check({ meetingDate: null })).errors).toEqual([]);
      expect((await check({ meetingDate: '2026-12' })).errors).toEqual([
        'meetingDate',
      ]);
    });
  });

  describe('delete', () => {
    it('deletes a meeting of the current user', async () => {
      const mine = meeting({ status: 'processing' });
      repository.findOneBy.mockResolvedValue(mine);

      await meetingsService.remove(WS, 'meeting-id');

      expect(repository.remove).toHaveBeenCalledWith(mine);
    });

    it('refuses to delete a meeting being recorded (409)', async () => {
      repository.findOneBy.mockResolvedValue(meeting({ status: 'recording' }));

      await expect(meetingsService.remove(WS, 'meeting-id')).rejects.toThrow(
        ConflictException,
      );
      expect(repository.remove).not.toHaveBeenCalled();
    });

    it('takes the transcript segments with it (ON DELETE CASCADE)', () => {
      const relation = getMetadataArgsStorage().relations.find(
        (r) => r.target === TranscriptSegment && r.propertyName === 'meeting',
      );

      expect(relation?.options.onDelete).toBe('CASCADE');
    });
  });

  describe('recording status transitions', () => {
    it.each(['draft', 'error'] as const)(
      'starts recording from %s: status recording and startedAt set',
      async (status) => {
        repository.findOneBy.mockResolvedValue(meeting({ status }));

        const { meeting: started, previousStatus } =
          await meetingsService.startRecording(WS, 'meeting-id');

        expect(previousStatus).toBe(status);
        expect(started.status).toBe('recording');
        expect(started.startedAt).toBeInstanceOf(Date);
        expect(started.endedAt).toBeNull();
      },
    );

    it.each(['recording', 'processing', 'to_review', 'done'] as const)(
      'refuses to record a meeting that is %s',
      async (status) => {
        repository.findOneBy.mockResolvedValue(meeting({ status }));

        await expect(
          meetingsService.startRecording(WS, 'meeting-id'),
        ).rejects.toThrow(ConflictException);
        expect(repository.save).not.toHaveBeenCalled();
      },
    );

    it('refuses to record a meeting whose extraction failed (the transcript is saved)', async () => {
      repository.findOneBy.mockResolvedValue(
        meeting({ status: 'error', errorMessage: 'The AI could not…' }),
      );

      await expect(
        meetingsService.startRecording(WS, 'meeting-id'),
      ).rejects.toThrow(
        new ConflictException(
          'This meeting has already been recorded: retry the extraction instead.',
        ),
      );
      expect(repository.save).not.toHaveBeenCalled();
    });

    it("refuses to record someone else's meeting (404)", async () => {
      repository.findOneBy.mockResolvedValue(null);

      await expect(
        meetingsService.startRecording('workspace-b', 'meeting-id'),
      ).rejects.toThrow(NotFoundException);
    });

    it('finishes with endedAt and the duration in seconds', async () => {
      const startedAt = new Date(Date.now() - 95_000);
      repository.findOneByOrFail.mockResolvedValue(
        meeting({ status: 'recording', startedAt }),
      );

      const finished = await meetingsService.finishRecording(
        'meeting-id',
        'processing',
      );

      expect(finished.status).toBe('processing');
      expect(finished.endedAt).toBeInstanceOf(Date);
      expect(finished.durationSeconds).toBeGreaterThanOrEqual(95);
      expect(finished.durationSeconds).toBeLessThan(97);
    });

    it('puts the previous status back when the start is cancelled', async () => {
      await meetingsService.cancelRecording('meeting-id', 'draft');

      expect(repository.update).toHaveBeenCalledWith('meeting-id', {
        status: 'draft',
        startedAt: null,
      });
    });
  });
});
