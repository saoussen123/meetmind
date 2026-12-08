import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { TranscriptSegment } from './transcript-segment.entity';
import { TranscriptsService } from './transcripts.service';

describe('TranscriptsService', () => {
  let transcriptsService: TranscriptsService;
  const repository = { create: jest.fn(), save: jest.fn(), find: jest.fn() };

  beforeEach(async () => {
    jest.resetAllMocks();
    repository.create.mockImplementation(
      (data: Partial<TranscriptSegment>) => data,
    );
    repository.save.mockImplementation((data: Partial<TranscriptSegment>) =>
      Promise.resolve({ id: 'segment-id', ...data }),
    );

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TranscriptsService,
        {
          provide: getRepositoryToken(TranscriptSegment),
          useValue: repository,
        },
      ],
    }).compile();

    transcriptsService = module.get(TranscriptsService);
  });

  it('saves a final segment for the meeting', async () => {
    const saved = await transcriptsService.saveFinal('meeting-id', {
      speaker: 'S1',
      text: 'Hello, team.',
      startTime: 0.1,
      endTime: 0.9,
    });

    expect(repository.create).toHaveBeenCalledWith({
      meetingId: 'meeting-id',
      speaker: 'S1',
      text: 'Hello, team.',
      startTime: 0.1,
      endTime: 0.9,
    });
    expect(saved.id).toBe('segment-id');
  });

  it('stores an unknown speaker as null', async () => {
    await transcriptsService.saveFinal('meeting-id', {
      speaker: null,
      text: 'Bonjour',
      startTime: 1,
      endTime: 2,
    });

    expect(repository.create).toHaveBeenCalledWith(
      expect.objectContaining({ speaker: null }),
    );
  });

  it('lists the segments of a meeting in speaking order', async () => {
    repository.find.mockResolvedValue([]);

    await transcriptsService.findForMeeting('meeting-id');

    expect(repository.find).toHaveBeenCalledWith({
      where: { meetingId: 'meeting-id' },
      order: { startTime: 'ASC', createdAt: 'ASC' },
    });
  });
});
