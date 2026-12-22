import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, Repository } from 'typeorm';
import {
  AiClientService,
  AiExtractionError,
  AiExtractionResult,
  AiFinalResult,
  AiReviewItem,
  AiServiceUnavailableError,
} from '../ai-client/ai-client.service';
import {
  DEFAULT_TIMEZONE,
  implausibleDueDate,
  localDay,
  meetingReferenceDay,
} from '../../common/dates';
import {
  TaskNotificationsService,
  type NotifySummary,
} from '../mail/task-notifications.service';
import { Meeting, MeetingStatus } from '../meetings/meeting.entity';
import { MeetingsService } from '../meetings/meetings.service';
import { matchParticipant, type Participant } from '../meetings/participants';
import { NotificationsService } from '../notifications/notifications.service';
import { TranscriptsService } from '../meetings/transcripts.service';
import { Task } from '../tasks/task.entity';
import { TrelloService, type TrelloSendResult } from '../trello/trello.service';
import { matchMember, type DirectoryEntry } from '../workspaces/assignee-match';
import { WorkspacesService } from '../workspaces/workspaces.service';
import { Decision } from './decision.entity';
import { ReviewDto } from './dto/review.dto';

// An extraction can be (re)started while the meeting waits for it or after it failed
const EXTRACTABLE_STATUSES: MeetingStatus[] = ['processing', 'error'];

// Stored on the meeting (errorMessage) and shown on /meetings/[id]
export const EXTRACTION_ERRORS = {
  empty: 'Nothing was transcribed: there is nothing to extract.',
  failed:
    'The AI could not extract the decisions and tasks. Retry the extraction.',
  unavailable:
    'The AI service is not reachable. Retry the extraction in a moment.',
} as const;

export type MeetingResults = {
  summary: string | null;
  errorMessage: string | null;
  decisions: Decision[];
  tasks: Task[];
};

// POST /meetings/:id/review also says what happened on Trello, and who gets an email
export type ReviewResult = MeetingResults & {
  trello: TrelloSendResult;
  notifications: NotifySummary;
};

const EDITABLE_FIELDS = [
  'title',
  'description',
  'assigneeName',
  'assigneeEmail',
  'dueDate',
] as const;

// AI extraction of a recorded meeting, then the user's review (LangGraph interrupt / resume in the ai-service)
@Injectable()
export class ExtractionService {
  private readonly logger = new Logger(ExtractionService.name);
  // Meetings whose extraction / review is running in this process
  private readonly extracting = new Set<string>();
  private readonly reviewing = new Set<string>();

  constructor(
    private readonly meetingsService: MeetingsService,
    private readonly transcriptsService: TranscriptsService,
    private readonly aiClient: AiClientService,
    private readonly trelloService: TrelloService,
    private readonly notifications: TaskNotificationsService,
    private readonly workspaces: WorkspacesService,
    private readonly notificationFeed: NotificationsService,
    @InjectRepository(Meeting)
    private readonly meetingsRepository: Repository<Meeting>,
    @InjectRepository(Decision)
    private readonly decisionsRepository: Repository<Decision>,
    @InjectRepository(Task)
    private readonly tasksRepository: Repository<Task>,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

  // ===== Extraction =====

  // Fire and forget (after a recording stops): the result lands on the meeting
  startInBackground(meetingId: string): void {
    void this.run(meetingId);
  }

  // POST /meetings/:id/extract: run or re-run the extraction of a meeting of the workspace (in the background)
  async requestExtraction(
    workspaceId: string,
    meetingId: string,
  ): Promise<Meeting> {
    const meeting = await this.meetingsService.findOne(workspaceId, meetingId);
    if (this.extracting.has(meetingId)) {
      throw new ConflictException(
        'The extraction of this meeting is already running.',
      );
    }
    if (!EXTRACTABLE_STATUSES.includes(meeting.status)) {
      throw new ConflictException(
        'Only a meeting that is processing or whose extraction failed can be extracted.',
      );
    }
    const segments = await this.transcriptsService.findForMeeting(meetingId);
    if (segments.length === 0) {
      throw new BadRequestException(
        'This meeting has no transcript: record it first.',
      );
    }

    meeting.status = 'processing';
    meeting.errorMessage = null;
    await this.meetingsRepository.update(meetingId, {
      status: 'processing',
      errorMessage: null,
    });
    this.startInBackground(meetingId);
    return meeting;
  }

  // Resolves when the meeting is "to_review" or "error"; never throws
  async run(meetingId: string): Promise<void> {
    if (this.extracting.has(meetingId)) return;
    this.extracting.add(meetingId);
    try {
      const meeting = await this.meetingsRepository.findOneByOrFail({
        id: meetingId,
      });
      const segments = await this.transcriptsService.findForMeeting(meetingId);
      const result = await this.aiClient.extract({
        meetingId,
        language: meeting.language,
        meetingDate:
          meeting.meetingDate ??
          localDay(meeting.startedAt ?? meeting.createdAt),
        // "Today" for the AI: relative dates ("Friday") are resolved from this instant, in this zone
        meetingStartedAt: (
          meeting.startedAt ?? meeting.createdAt
        ).toISOString(),
        timezone: DEFAULT_TIMEZONE,
        // The AI matches spoken names; the emails stay here (assignees are matched on approval)
        participants: meeting.participants.map((p) => p.name),
        transcript: segments.map((s) => ({
          speaker: s.speaker,
          text: s.text,
          startTime: s.startTime,
        })),
      });
      await this.saveProposals(meetingId, meeting.workspaceId, {
        ...result,
        tasks: this.withPlausibleDueDates(meeting, result.tasks),
      });
      // The bell of the workspace's project managers (never throws)
      await this.notificationFeed.meetingReady(meeting.workspaceId, meeting);
      this.logger.log(
        `Extraction done (meeting ${meetingId}: ${result.decisions.length} decisions, ${result.tasks.length} tasks)`,
      );
    } catch (error) {
      await this.markFailed(meetingId, error);
    } finally {
      this.extracting.delete(meetingId);
    }
  }

  // Safety net after the ai-service's: a due date before the meeting or more than a year
  // after it (typically the wrong year) is dropped rather than saved
  private withPlausibleDueDates(
    meeting: Meeting,
    tasks: AiExtractionResult['tasks'],
  ): AiExtractionResult['tasks'] {
    const referenceDay = meetingReferenceDay(meeting);
    return tasks.map((task) => {
      const problem =
        task.dueDate && implausibleDueDate(task.dueDate, referenceDay);
      if (!problem) return task;
      this.logger.warn(
        `Due date ${task.dueDate} dropped (meeting ${meeting.id}, task "${task.title.slice(0, 80)}"): ${problem}`,
      );
      return { ...task, dueDate: null };
    });
  }

  private async saveProposals(
    meetingId: string,
    workspaceId: string,
    result: AiExtractionResult,
  ): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      // A re-run replaces the previous proposals
      await manager.delete(Decision, { meetingId });
      await manager.delete(Task, { meetingId });
      await manager.insert(
        Decision,
        result.decisions.map((d, position) => ({
          meetingId,
          position,
          text: d.text,
          sourceQuote: d.sourceQuote,
        })),
      );
      await manager.insert(
        Task,
        result.tasks.map((t, position) => ({
          meetingId,
          // A task is always in its meeting's workspace
          workspaceId,
          position,
          title: t.title.slice(0, 300),
          description: t.description,
          assigneeName: t.assigneeName?.slice(0, 200) ?? null,
          assigneeEmail: t.assigneeEmail?.slice(0, 254) ?? null,
          dueDate: t.dueDate,
          sourceQuote: t.sourceQuote,
          status: 'proposed' as const,
        })),
      );
      await manager.update(Meeting, meetingId, {
        summary: result.summary,
        status: 'to_review',
        errorMessage: null,
      });
    });
  }

  private async markFailed(meetingId: string, error: unknown): Promise<void> {
    const message =
      error instanceof AiServiceUnavailableError ||
      (error instanceof AiExtractionError && error.code === 'not_configured')
        ? EXTRACTION_ERRORS.unavailable
        : error instanceof AiExtractionError &&
            error.code === 'empty_transcript'
          ? EXTRACTION_ERRORS.empty
          : EXTRACTION_ERRORS.failed;
    this.logger.warn(
      `Extraction failed (meeting ${meetingId}): ${error instanceof Error ? error.message : String(error)}`,
    );
    try {
      await this.meetingsRepository.update(meetingId, {
        status: 'error',
        errorMessage: message,
      });
    } catch {
      // The meeting was deleted meanwhile: nothing to update
    }
  }

  // ===== Results and review =====

  async getResults(
    workspaceId: string,
    meetingId: string,
  ): Promise<MeetingResults> {
    const meeting = await this.meetingsService.findOne(workspaceId, meetingId);
    const [decisions, tasks] = await Promise.all([
      this.decisionsRepository.find({
        where: { meetingId },
        order: { position: 'ASC' },
      }),
      this.tasksRepository.find({
        where: { meetingId },
        order: { position: 'ASC' },
      }),
    ]);
    return {
      summary: meeting.summary,
      errorMessage: meeting.errorMessage,
      decisions,
      tasks,
    };
  }

  // POST /meetings/:id/review: one action per proposed task → ai-service resume → final statuses
  // workspaceId: the active workspace (the meeting must be in it) · userId: the approving project manager
  async review(
    workspaceId: string,
    userId: string,
    meetingId: string,
    dto: ReviewDto,
  ): Promise<ReviewResult> {
    const meeting = await this.meetingsService.findOne(workspaceId, meetingId);
    if (meeting.status !== 'to_review') {
      throw new ConflictException('This meeting is not waiting for a review.');
    }
    if (this.reviewing.has(meetingId)) {
      throw new ConflictException('This review is already being submitted.');
    }

    const proposed = await this.tasksRepository.find({
      where: { meetingId, status: 'proposed' },
      order: { position: 'ASC' },
    });
    const review = this.toAiReview(proposed, dto);

    this.reviewing.add(meetingId);
    try {
      const final = await this.resume(meetingId, review);
      const directory = await this.workspaces.directory(workspaceId);
      await this.dataSource.transaction((manager) =>
        this.applyFinal(
          manager,
          meetingId,
          proposed,
          final,
          meeting.participants ?? [],
          directory,
        ),
      );
    } finally {
      this.reviewing.delete(meetingId);
    }
    // The bell of each assignee who is a member of the workspace (never throws)
    const approved = await this.tasksRepository.find({
      where: { meetingId, status: 'todo' },
      order: { position: 'ASC' },
    });
    await this.notificationFeed.tasksAssigned(workspaceId, approved, userId);
    // After the save: a Trello problem never fails the review (it is stored on the tasks)
    // newBoardName / trelloTarget: only for this meeting, the default board is not changed
    const trello = await this.trelloService.sendApprovedTasks(
      meetingId,
      workspaceId,
      userId,
      { trelloTarget: dto.trelloTarget, newBoardName: dto.newBoardName },
    );
    // The emails go after the cards (they link them), in the background: the response does not wait.
    // A failure is stored on the task (notifyError), never on the review.
    const notifications = await this.notifications.prepare(
      meetingId,
      workspaceId,
      userId,
    );
    if (
      notifications.status === 'queued' ||
      notifications.missingEmail.length
    ) {
      this.notifications
        .notifyMeeting(meetingId, workspaceId, userId)
        .catch((error: unknown) =>
          this.logger.error(
            `Emails of meeting ${meetingId} failed: ${error instanceof Error ? error.message : String(error)}`,
          ),
        );
    }
    return {
      ...(await this.getResults(workspaceId, meetingId)),
      trello,
      notifications,
    };
  }

  // Every proposed task exactly once; edited fields are only sent with "edit"
  private toAiReview(proposed: Task[], dto: ReviewDto): AiReviewItem[] {
    const byId = new Map(proposed.map((task) => [task.id, task]));
    const seen = new Set<string>();
    for (const item of dto.tasks) {
      if (!byId.has(item.id)) {
        throw new BadRequestException(
          'The review contains a task that is not waiting for a review.',
        );
      }
      if (seen.has(item.id)) {
        throw new BadRequestException('Each task can only be reviewed once.');
      }
      seen.add(item.id);
    }
    if (seen.size !== proposed.length) {
      throw new BadRequestException(
        'Every proposed task needs an action (approve, edit or reject).',
      );
    }

    return dto.tasks.map((item) => {
      const index = byId.get(item.id)!.position;
      if (item.action !== 'edit') return { index, action: item.action };
      const edited: AiReviewItem = { index, action: 'edit' };
      for (const field of EDITABLE_FIELDS) {
        if (item[field] !== undefined) {
          (edited as Record<string, unknown>)[field] = item[field];
        }
      }
      return edited;
    });
  }

  private async resume(
    meetingId: string,
    review: AiReviewItem[],
  ): Promise<AiFinalResult> {
    try {
      return await this.aiClient.resume(meetingId, review);
    } catch (error) {
      if (error instanceof AiExtractionError) {
        if (error.code === 'no_pending_review') {
          throw new ConflictException(
            'The review session expired. Re-run the extraction.',
          );
        }
        if (error.code === 'invalid_review' || error.code === 'http_422') {
          throw new BadRequestException(error.message);
        }
      }
      this.logger.warn(
        `Resume failed (meeting ${meetingId}): ${error instanceof Error ? error.message : String(error)}`,
      );
      throw new ServiceUnavailableException(
        'The AI service could not save the review. Please try again in a moment.',
      );
    }
  }

  // The graph's final lists are the source of truth: approved (with the edits) → todo, rejected → rejected.
  // Each approved task is linked to the workspace member it is assigned to (assigneeUserId), if any.
  private async applyFinal(
    manager: EntityManager,
    meetingId: string,
    proposed: Task[],
    final: AiFinalResult,
    participants: Participant[],
    directory: DirectoryEntry[],
  ): Promise<void> {
    const byPosition = new Map(proposed.map((task) => [task.position, task]));
    for (const approved of final.approved) {
      const task = byPosition.get(approved.index);
      if (!task) continue;
      const assigneeName = approved.assigneeName?.slice(0, 200) ?? null;
      // An email given in the review wins, else the matching participant's ("Saoussen" ↔ "Saoussen Mraihi")
      const assigneeEmail =
        approved.assigneeEmail?.slice(0, 254) ??
        matchParticipant(approved.assigneeName, participants)?.email ??
        null;
      await manager.update(Task, task.id, {
        title: approved.title.slice(0, 300),
        description: approved.description,
        assigneeName,
        assigneeEmail,
        assigneeUserId: matchMember(assigneeName, assigneeEmail, directory),
        dueDate: approved.dueDate,
        status: 'todo',
      });
    }
    const rejectedIds = final.rejected
      .map((index) => byPosition.get(index)?.id)
      .filter((id): id is string => Boolean(id));
    if (rejectedIds.length > 0) {
      await manager.update(
        Task,
        { id: In(rejectedIds) },
        { status: 'rejected' },
      );
    }
    await manager.update(Meeting, meetingId, { status: 'done' });
  }
}
