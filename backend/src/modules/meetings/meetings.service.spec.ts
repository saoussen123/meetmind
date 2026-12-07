import { NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Meeting } from './meeting.entity';
import { MeetingsService } from './meetings.service';

describe('MeetingsService', () => {
  let meetingsService: MeetingsService;
  const repository = {
    find: jest.fn(),
    findOneBy: jest.fn(),
    create: jest.fn(),
    save: jest.fn(),
    remove: jest.fn(),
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
      createdById: ME,
    });
    expect(result).toEqual({
      id: 'meeting-id',
      title: 'Weekly sync',
      status: 'draft',
      createdById: ME,
    });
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
});
