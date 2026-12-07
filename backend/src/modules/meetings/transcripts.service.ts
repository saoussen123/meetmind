import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TranscriptSegment } from './transcript-segment.entity';

export type FinalSegment = Pick<
  TranscriptSegment,
  'speaker' | 'text' | 'startTime' | 'endTime'
>;

// No ownership check here: callers pass a meeting already loaded for the current user
@Injectable()
export class TranscriptsService {
  constructor(
    @InjectRepository(TranscriptSegment)
    private readonly segmentsRepository: Repository<TranscriptSegment>,
  ) {}

  saveFinal(
    meetingId: string,
    segment: FinalSegment,
  ): Promise<TranscriptSegment> {
    return this.segmentsRepository.save(
      this.segmentsRepository.create({
        meetingId,
        speaker: segment.speaker || null,
        text: segment.text,
        startTime: segment.startTime,
        endTime: segment.endTime,
      }),
    );
  }

  // In speaking order
  findForMeeting(meetingId: string): Promise<TranscriptSegment[]> {
    return this.segmentsRepository.find({
      where: { meetingId },
      order: { startTime: 'ASC', createdAt: 'ASC' },
    });
  }
}
