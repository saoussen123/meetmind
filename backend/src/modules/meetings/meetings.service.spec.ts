import { ConflictException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Meeting } from './meeting.entity';
import { MeetingsService } from './meetings.service';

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

  const ME = 'user-me';
  const meeting = (overrides: Partial<Meeting> = {}): Meeting =>
    ({
      id: 'meeting-id',
      title: 'Sprint planning',
      status: 'draft',
      startedAt: null,
      endedAt: null,
      durationSeconds: null,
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
      ],
    }).compile();

    meetingsService = module.get(MeetingsService);
  });

  it('creates a draft meeting owned by the current user', async () => {
    const result = await meetingsService.create(ME, { title: 'Weekly sync' });

    expect(repository.create).toHaveBeenCalledWith({
      title: 'Weekly sync',
      status: 'draft',
      language: 'en',
      createdById: ME,
    });
    expect(result).toEqual({
      id: 'meeting-id',
      title: 'Weekly sync',
      status: 'draft',
      language: 'en',
      createdById: ME,
    });
  });

  it('keeps the spoken language chosen at creation', async () => {
    await meetingsService.create(ME, { title: 'Réunion', language: 'fr' });

    expect(repository.create).toHaveBeenCalledWith(
      expect.objectContaining({ language: 'fr' }),
    );
  });

  it('lists only the current user meetings, newest first', async () => {
    const mine = [meeting()];
    repository.find.mockResolvedValue(mine);

    await expect(meetingsService.findAll(ME)).resolves.toBe(mine);
    expect(repository.find).toHaveBeenCalledWith({
      where: { createdById: ME },
      order: { createdAt: 'DESC' },
    });
  });

  it('returns a meeting of the current user', async () => {
    repository.findOneBy.mockResolvedValue(meeting());

    await expect(meetingsService.findOne(ME, 'meeting-id')).resolves.toEqual(
      meeting(),
    );
    expect(repository.findOneBy).toHaveBeenCalledWith({
      id: 'meeting-id',
      createdById: ME,
    });
  });

  // The query is scoped to the owner, so another user's meeting is simply not found
  describe("someone else's meeting", () => {
    beforeEach(() => repository.findOneBy.mockResolvedValue(null));

    it('is a 404 on get', async () => {
      await expect(
        meetingsService.findOne('other-user', 'meeting-id'),
      ).rejects.toThrow(NotFoundException);
    });

    it('is a 404 on update and nothing is saved', async () => {
      await expect(
        meetingsService.update('other-user', 'meeting-id', { status: 'done' }),
      ).rejects.toThrow(NotFoundException);
      expect(repository.save).not.toHaveBeenCalled();
    });

    it('is a 404 on delete and nothing is removed', async () => {
      await expect(
        meetingsService.remove('other-user', 'meeting-id'),
      ).rejects.toThrow(NotFoundException);
      expect(repository.remove).not.toHaveBeenCalled();
    });
  });

  it('updates only the fields that are sent', async () => {
    repository.findOneBy.mockResolvedValue(meeting());

    const result = await meetingsService.update(ME, 'meeting-id', {
      status: 'to_review',
    });

    expect(result.title).toBe('Sprint planning');
    expect(result.status).toBe('to_review');
  });

  it('deletes a meeting of the current user', async () => {
    const mine = meeting();
    repository.findOneBy.mockResolvedValue(mine);

    await meetingsService.remove(ME, 'meeting-id');

    expect(repository.remove).toHaveBeenCalledWith(mine);
  });

  describe('recording status transitions', () => {
    it.each(['draft', 'error'] as const)(
      'starts recording from %s: status recording and startedAt set',
      async (status) => {
        repository.findOneBy.mockResolvedValue(meeting({ status }));

        const { meeting: started, previousStatus } =
          await meetingsService.startRecording(ME, 'meeting-id');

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
          meetingsService.startRecording(ME, 'meeting-id'),
        ).rejects.toThrow(ConflictException);
        expect(repository.save).not.toHaveBeenCalled();
      },
    );

    it("refuses to record someone else's meeting (404)", async () => {
      repository.findOneBy.mockResolvedValue(null);

      await expect(
        meetingsService.startRecording('other-user', 'meeting-id'),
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
