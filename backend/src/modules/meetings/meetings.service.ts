import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CreateMeetingDto } from './dto/create-meeting.dto';
import { UpdateMeetingDto } from './dto/update-meeting.dto';
import { ParticipantDto } from './dto/meeting-fields';
import { Meeting, MeetingStatus } from './meeting.entity';
import type { Participant } from './participants';

// A meeting can be recorded while it is a draft, or again after a failed recording
const RECORDABLE_STATUSES: MeetingStatus[] = ['draft', 'error'];

// Status after the recording: "processing" (extraction comes next) or "error" when nothing was saved
export type RecordingOutcome = Extract<MeetingStatus, 'processing' | 'error'>;

// Plain objects in the jsonb column (no class instance, no empty email)
const toStored = (participants: ParticipantDto[]): Participant[] =>
  participants.map(({ name, email }) => (email ? { name, email } : { name }));

// Every method takes the current user's id: a meeting is only visible to its creator
@Injectable()
export class MeetingsService {
  constructor(
    @InjectRepository(Meeting)
    private readonly meetingsRepository: Repository<Meeting>,
  ) {}

  findAll(userId: string): Promise<Meeting[]> {
    return this.meetingsRepository.find({
      where: { createdById: userId },
      order: { createdAt: 'DESC' },
    });
  }

  // Someone else's meeting is a 404 too: its existence is not revealed
  async findOne(userId: string, id: string): Promise<Meeting> {
    const meeting = await this.meetingsRepository.findOneBy({
      id,
      createdById: userId,
    });
    if (!meeting) {
      throw new NotFoundException('Meeting not found');
    }
    return meeting;
  }

  create(userId: string, dto: CreateMeetingDto): Promise<Meeting> {
    return this.meetingsRepository.save(
      this.meetingsRepository.create({
        title: dto.title,
        status: 'draft',
        language: dto.language ?? 'en',
        meetingDate: dto.meetingDate ?? null,
        participants: toStored(dto.participants ?? []),
        createdById: userId,
      }),
    );
  }

  async update(
    userId: string,
    id: string,
    dto: UpdateMeetingDto,
  ): Promise<Meeting> {
    const meeting = await this.findOne(userId, id);
    // The language is sent to the transcription when the recording starts:
    // changing it afterwards would not match the saved transcript
    if (
      dto.language !== undefined &&
      dto.language !== meeting.language &&
      meeting.status !== 'draft'
    ) {
      throw new BadRequestException(
        'The language can only be changed before the recording starts.',
      );
    }
    if (dto.title !== undefined) meeting.title = dto.title;
    if (dto.language !== undefined) meeting.language = dto.language;
    if (dto.meetingDate !== undefined) meeting.meetingDate = dto.meetingDate;
    if (dto.participants !== undefined) {
      meeting.participants = toStored(dto.participants);
    }
    return this.meetingsRepository.save(meeting);
  }

  // ===== Live recording (used by RecordingService) =====

  // Owner check + draft/error → recording. Returns the status to restore if the start fails.
  async startRecording(
    userId: string,
    id: string,
  ): Promise<{ meeting: Meeting; previousStatus: MeetingStatus }> {
    const meeting = await this.findOne(userId, id);
    // "error" with a message: the extraction failed, the transcript is saved → retry the extraction instead
    if (meeting.status === 'error' && meeting.errorMessage) {
      throw new ConflictException(
        'This meeting has already been recorded: retry the extraction instead.',
      );
    }
    if (!RECORDABLE_STATUSES.includes(meeting.status)) {
      throw new ConflictException(
        meeting.status === 'recording'
          ? 'This meeting is already being recorded.'
          : 'This meeting has already been recorded.',
      );
    }

    const previousStatus = meeting.status;
    meeting.status = 'recording';
    meeting.startedAt = new Date();
    meeting.endedAt = null;
    meeting.durationSeconds = null;
    return {
      meeting: await this.meetingsRepository.save(meeting),
      previousStatus,
    };
  }

  // The transcription could not start: the meeting goes back to how it was
  async cancelRecording(
    id: string,
    previousStatus: MeetingStatus,
  ): Promise<void> {
    await this.meetingsRepository.update(id, {
      status: previousStatus,
      startedAt: null,
    });
  }

  // recording → processing | error, with endedAt and the duration
  async finishRecording(
    id: string,
    outcome: RecordingOutcome,
  ): Promise<Meeting> {
    const meeting = await this.meetingsRepository.findOneByOrFail({ id });
    const endedAt = new Date();
    meeting.status = outcome;
    meeting.endedAt = endedAt;
    meeting.durationSeconds = meeting.startedAt
      ? Math.max(
          0,
          Math.round((endedAt.getTime() - meeting.startedAt.getTime()) / 1000),
        )
      : null;
    return this.meetingsRepository.save(meeting);
  }

  // The transcript segments go with it (ON DELETE CASCADE)
  async remove(userId: string, id: string): Promise<void> {
    const meeting = await this.findOne(userId, id);
    if (meeting.status === 'recording') {
      throw new ConflictException(
        'This meeting is being recorded. Stop the recording before deleting it.',
      );
    }
    await this.meetingsRepository.remove(meeting);
  }
}
