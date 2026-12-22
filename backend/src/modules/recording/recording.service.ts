import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  AiClientService,
  AiServiceUnavailableError,
  AiTranscriptEvent,
  AiTranscriptionError,
  AiTranscriptionStream,
} from '../ai-client/ai-client.service';
import type { AuthUser } from '../auth/auth.service';
import { transcriptionVocabulary } from './vocabulary';
import { ExtractionService } from '../extraction/extraction.service';
import { Meeting } from '../meetings/meeting.entity';
import { MeetingsService } from '../meetings/meetings.service';
import { TranscriptsService } from '../meetings/transcripts.service';
import { MANAGER_ONLY } from '../workspaces/roles';
import { WorkspacesService } from '../workspaces/workspaces.service';

// Audio sent by the browser: raw PCM signed 16-bit little-endian, mono, 16 kHz
export const SAMPLE_RATE = 16_000;
// ~100 ms chunks are 3.2 KB: anything far bigger is not from our recorder
const MAX_CHUNK_BYTES = 64 * 1024;

// Error codes shown by the frontend: invalid_request, not_found, not_allowed, already_recording,
// not_recording, ai_unavailable, connection_lost, internal, plus the ai-service / Speechmatics
// codes passed through (busy, quota_exceeded, speechmatics_auth…)
export type RecordingErrorCode = string;

export class RecordingError extends Error {
  constructor(
    readonly code: RecordingErrorCode,
    message: string,
  ) {
    super(message);
  }
}

// What the service sends back to the browser
export type RecordingEmitter = {
  transcript: (event: AiTranscriptEvent & { id?: string }) => void;
  error: (code: RecordingErrorCode, message: string) => void;
};

type Session = {
  meetingId: string;
  stream: AiTranscriptionStream | null; // null while the ai-service is starting
  savedCount: number;
  // Final segments are saved one after the other, in arrival order
  pendingSaves: Promise<void>;
  finishing: boolean;
  // The browser left while the ai-service was still starting
  abandoned: boolean;
};

// One recording per socket (key: socket id)
@Injectable()
export class RecordingService {
  private readonly logger = new Logger(RecordingService.name);
  private readonly sessions = new Map<string, Session>();

  constructor(
    private readonly meetingsService: MeetingsService,
    private readonly transcriptsService: TranscriptsService,
    private readonly aiClient: AiClientService,
    private readonly extractionService: ExtractionService,
    private readonly workspaces: WorkspacesService,
  ) {}

  async start(
    socketId: string,
    user: AuthUser,
    meetingId: string,
    emit: RecordingEmitter,
  ): Promise<Meeting> {
    if (this.sessions.has(socketId)) {
      throw new RecordingError(
        'already_recording',
        'A recording is already running in this tab.',
      );
    }

    let started: Awaited<ReturnType<MeetingsService['startRecording']>>;
    try {
      // The socket has no X-Workspace-Id: the meeting's workspace is checked here.
      // Not a member: 404 (not revealed) · not its project manager: not_allowed
      const found = await this.meetingsService.findById(meetingId);
      const role =
        found && (await this.workspaces.roleOf(found.workspaceId, user.id));
      if (!found || !role) {
        throw new RecordingError('not_found', 'Meeting not found.');
      }
      if (role !== 'manager') {
        throw new RecordingError('not_allowed', MANAGER_ONLY);
      }
      // draft/error → recording (409)
      started = await this.meetingsService.startRecording(
        found.workspaceId,
        meetingId,
      );
    } catch (error) {
      throw toRecordingError(error);
    }
    const { meeting, previousStatus } = started;

    const session: Session = {
      meetingId: meeting.id,
      stream: null,
      savedCount: 0,
      pendingSaves: Promise.resolve(),
      finishing: false,
      abandoned: false,
    };
    this.sessions.set(socketId, session);

    try {
      session.stream = await this.aiClient.openTranscription(
        {
          meetingId: meeting.id,
          language: meeting.language,
          sampleRate: SAMPLE_RATE,
          // Names Speechmatics should spell right (participants + the user)
          vocabulary: transcriptionVocabulary(meeting.participants ?? [], user),
        },
        {
          onTranscript: (event) => this.onTranscript(session, event, emit),
          onError: (code, message) => {
            emit.error(code, message);
            void this.fail(socketId);
          },
          onClose: () => {
            emit.error(
              'connection_lost',
              'The transcription service disconnected.',
            );
            void this.fail(socketId);
          },
        },
      );
    } catch (error) {
      this.sessions.delete(socketId);
      await this.meetingsService.cancelRecording(meeting.id, previousStatus);
      throw toRecordingError(error);
    }

    if (session.abandoned) {
      await this.fail(socketId);
      throw new RecordingError('connection_lost', 'The browser disconnected.');
    }

    this.logger.log(`Recording started (meeting ${meeting.id})`);
    return meeting;
  }

  audio(socketId: string, chunk: unknown): void {
    const session = this.sessions.get(socketId);
    if (!session?.stream || session.finishing) return;
    if (
      !Buffer.isBuffer(chunk) ||
      chunk.length === 0 ||
      chunk.length > MAX_CHUNK_BYTES
    ) {
      return; // ignore anything that is not a PCM chunk
    }
    session.stream.sendAudio(chunk);
  }

  // Normal end: last finals saved, then recording → processing
  async stop(socketId: string): Promise<Meeting> {
    const session = this.sessions.get(socketId);
    if (!session?.stream || session.finishing) {
      throw new RecordingError('not_recording', 'No recording is running.');
    }
    session.finishing = true;

    await session.stream.stop();
    await session.pendingSaves;
    this.sessions.delete(socketId);

    this.logger.log(
      `Recording stopped (meeting ${session.meetingId}, ${session.savedCount} segments)`,
    );
    const meeting = await this.meetingsService.finishRecording(
      session.meetingId,
      'processing',
    );
    // Not awaited: the stop answers now, the meeting becomes "to_review" or "error" later
    this.extractionService.startInBackground(session.meetingId);
    return meeting;
  }

  disconnect(socketId: string): Promise<void> {
    const session = this.sessions.get(socketId);
    if (!session) return Promise.resolve();
    if (!session.stream) {
      // start() is still waiting for the ai-service: it will clean up
      session.abandoned = true;
      return Promise.resolve();
    }
    return this.fail(socketId);
  }

  // Browser gone or transcription failed: keep what was saved ("processing"), else "error"
  private async fail(socketId: string): Promise<void> {
    const session = this.sessions.get(socketId);
    if (!session || session.finishing) return;
    session.finishing = true;
    this.sessions.delete(socketId);

    session.stream?.close();
    await session.pendingSaves;

    const outcome = session.savedCount > 0 ? 'processing' : 'error';
    this.logger.warn(
      `Recording interrupted (meeting ${session.meetingId}, ${session.savedCount} segments) → ${outcome}`,
    );
    await this.meetingsService.finishRecording(session.meetingId, outcome);
    if (outcome === 'processing') {
      this.extractionService.startInBackground(session.meetingId);
    }
  }

  private onTranscript(
    session: Session,
    event: AiTranscriptEvent,
    emit: RecordingEmitter,
  ): void {
    if (event.type === 'partial') {
      emit.transcript(event);
      return;
    }
    // Only FINAL segments are saved; the browser gets them once they are in the database
    session.pendingSaves = session.pendingSaves
      .then(async () => {
        const saved = await this.transcriptsService.saveFinal(
          session.meetingId,
          event,
        );
        session.savedCount += 1;
        emit.transcript({ ...event, id: saved.id });
      })
      .catch((error: unknown) => {
        this.logger.error(
          `Could not save a transcript segment (meeting ${session.meetingId})`,
          error instanceof Error ? error.stack : String(error),
        );
      });
  }
}

function toRecordingError(error: unknown): RecordingError {
  if (error instanceof RecordingError) return error;
  if (error instanceof NotFoundException) {
    return new RecordingError('not_found', 'Meeting not found.');
  }
  if (error instanceof ConflictException) {
    return new RecordingError('not_allowed', error.message);
  }
  if (error instanceof AiTranscriptionError) {
    return new RecordingError(error.code, error.message);
  }
  if (error instanceof AiServiceUnavailableError) {
    return new RecordingError(
      'ai_unavailable',
      'The transcription service is unavailable. Please try again later.',
    );
  }
  return new RecordingError(
    'internal',
    'Something went wrong. Please try again.',
  );
}
