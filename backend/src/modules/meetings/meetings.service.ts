import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  type MeetingWithTaskCount,
  taskCountsByMeeting,
  withTaskCount,
} from '../tasks/task-counts';
import { Task } from '../tasks/task.entity';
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

// Every method takes the active workspace's id (WorkspaceGuard): a meeting is only visible to its members
@Injectable()
export class MeetingsService {
  constructor(
    @InjectRepository(Meeting)
    private readonly meetingsRepository: Repository<Meeting>,
    @InjectRepository(Task)
    private readonly tasksRepository: Repository<Task>,
  ) {}

  async findAll(workspaceId: string): Promise<MeetingWithTaskCount[]> {
    const meetings = await this.meetingsRepository.find({
      where: { workspaceId },
      order: { createdAt: 'DESC' },
    });
    return withTaskCount(
      meetings,
      await taskCountsByMeeting(this.tasksRepository, workspaceId, meetings),
    );
  }

  // Another workspace's meeting is a 404 too: its existence is not revealed
  async findOne(workspaceId: string, id: string): Promise<Meeting> {
    const meeting = await this.meetingsRepository.findOneBy({
      id,
      workspaceId,
    });
    if (!meeting) {
      throw new NotFoundException('Meeting not found');
    }
    return meeting;
  }

  // Without the workspace check: the recording gateway has no X-Workspace-Id, it checks the role itself
  findById(id: string): Promise<Meeting | null> {
    return this.meetingsRepository.findOneBy({ id });
  }

  create(
    workspaceId: string,
    userId: string,
    dto: CreateMeetingDto,
  ): Promise<Meeting> {
    return this.meetingsRepository.save(
      this.meetingsRepository.create({
        title: dto.title,
        status: 'draft',
        language: dto.language ?? 'en',
        meetingDate: dto.meetingDate ?? null,
        participants: toStored(dto.participants ?? []),
        workspaceId,
        createdById: userId,
      }),
    );
  }

  async update(
    workspaceId: string,
    id: string,
    dto: UpdateMeetingDto,
  ): Promise<Meeting> {
    const meeting = await this.findOne(workspaceId, id);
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

  // Workspace check + draft/error → recording. Returns the status to restore if the start fails.
  async startRecording(
    workspaceId: string,
    id: string,
  ): Promise<{ meeting: Meeting; previousStatus: MeetingStatus }> {
    const meeting = await this.findOne(workspaceId, id);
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
  async remove(workspaceId: string, id: string): Promise<void> {
    const meeting = await this.findOne(workspaceId, id);
    if (meeting.status === 'recording') {
      throw new ConflictException(
        'This meeting is being recorded. Stop the recording before deleting it.',
      );
    }
    await this.meetingsRepository.remove(meeting);
  }
}
