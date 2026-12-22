import { ConflictException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import {
  AiClientService,
  AiServiceUnavailableError,
  AiTranscriptionError,
  TranscriptionHandlers,
} from '../ai-client/ai-client.service';
import type { AuthUser } from '../auth/auth.service';
import { ExtractionService } from '../extraction/extraction.service';
import { Meeting } from '../meetings/meeting.entity';
import { MeetingsService } from '../meetings/meetings.service';
import { TranscriptsService } from '../meetings/transcripts.service';
import { WorkspacesService } from '../workspaces/workspaces.service';
import { RecordingEmitter, RecordingService } from './recording.service';

describe('RecordingService', () => {
  let recordingService: RecordingService;
  let handlers: TranscriptionHandlers;

  const SOCKET = 'socket-1';
  const MEETING_ID = '7f8c2a1e-1b2c-4d5e-8f90-123456789abc';
  const user: AuthUser = {
    id: 'user-me',
    email: 'me@example.com',
    firstName: null,
    lastName: null,
  };
  const meeting: Pick<Meeting, 'id' | 'status' | 'language'> = {
    id: MEETING_ID,
    status: 'recording',
    language: 'fr',
  };

  const meetingsService = {
    findById: jest.fn(),
    startRecording: jest.fn(),
    cancelRecording: jest.fn(),
    finishRecording: jest.fn(),
  };
  const transcriptsService = { saveFinal: jest.fn() };
  const stream = { sendAudio: jest.fn(), stop: jest.fn(), close: jest.fn() };
  const aiClient = { openTranscription: jest.fn() };
  const extractionService = { startInBackground: jest.fn() };
  const workspaces = { roleOf: jest.fn() };
  const emit: jest.Mocked<RecordingEmitter> = {
    transcript: jest.fn(),
    error: jest.fn(),
  };

  const final = {
    type: 'final' as const,
    text: 'Bonjour à tous.',
    speaker: 'S1',
    startTime: 0.2,
    endTime: 1.4,
  };

  // Lets the queued segment saves (promise chain) run
  const flush = () => new Promise((resolve) => setImmediate(resolve));

  beforeEach(async () => {
    jest.resetAllMocks();
    meetingsService.findById.mockResolvedValue({
      ...meeting,
      workspaceId: 'workspace-a',
    });
    workspaces.roleOf.mockResolvedValue('manager');
    meetingsService.startRecording.mockResolvedValue({
      meeting,
      previousStatus: 'draft',
    });
    meetingsService.finishRecording.mockImplementation(
      (_id: string, status: string) => Promise.resolve({ ...meeting, status }),
    );
    transcriptsService.saveFinal.mockResolvedValue({ id: 'segment-id' });
    aiClient.openTranscription.mockImplementation(
      (_params: unknown, h: TranscriptionHandlers) => {
        handlers = h;
        return Promise.resolve(stream);
      },
    );
    stream.stop.mockResolvedValue(undefined);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RecordingService,
        { provide: MeetingsService, useValue: meetingsService },
        { provide: TranscriptsService, useValue: transcriptsService },
        { provide: AiClientService, useValue: aiClient },
        { provide: ExtractionService, useValue: extractionService },
        { provide: WorkspacesService, useValue: workspaces },
      ],
    }).compile();

    recordingService = module.get(RecordingService);
  });

  describe('start', () => {
    it('checks the role in the meeting workspace, then opens the transcription in the meeting language', async () => {
      await expect(
        recordingService.start(SOCKET, user, MEETING_ID, emit),
      ).resolves.toBe(meeting);

      expect(workspaces.roleOf).toHaveBeenCalledWith('workspace-a', user.id);
      expect(meetingsService.startRecording).toHaveBeenCalledWith(
        'workspace-a',
        MEETING_ID,
      );
      expect(aiClient.openTranscription).toHaveBeenCalledWith(
        {
          meetingId: MEETING_ID,
          language: 'fr',
          sampleRate: 16000,
          vocabulary: [],
        },
        expect.any(Object),
      );
    });

    it('refuses a meeting of a workspace the user is not in (not_found)', async () => {
      workspaces.roleOf.mockResolvedValue(null);

      await expect(
        recordingService.start(SOCKET, user, MEETING_ID, emit),
      ).rejects.toMatchObject({ code: 'not_found' });
      expect(meetingsService.startRecording).not.toHaveBeenCalled();
    });

    it.each(['member', 'viewer'] as const)(
      'refuses to record for a %s (not_allowed)',
      async (role) => {
        workspaces.roleOf.mockResolvedValue(role);

        await expect(
          recordingService.start(SOCKET, user, MEETING_ID, emit),
        ).rejects.toMatchObject({ code: 'not_allowed' });
        expect(meetingsService.startRecording).not.toHaveBeenCalled();
        expect(aiClient.openTranscription).not.toHaveBeenCalled();
      },
    );

    it('sends the participants and the user names as vocabulary', async () => {
      meetingsService.startRecording.mockResolvedValue({
        meeting: {
          ...meeting,
          participants: [
            { name: 'Feriel' },
            { name: 'Saoussen', email: 'saoussen@example.com' },
          ],
        },
        previousStatus: 'draft',
      });
      await recordingService.start(
        SOCKET,
        { ...user, firstName: 'Saoussen', lastName: 'Mraihi' },
        MEETING_ID,
        emit,
      );

      expect(aiClient.openTranscription).toHaveBeenCalledWith(
        expect.objectContaining({
          vocabulary: ['Feriel', 'Saoussen', 'Saoussen Mraihi', 'Mraihi'],
        }),
        expect.any(Object),
      );
    });

    it("refuses someone else's meeting without calling the ai-service", async () => {
      meetingsService.startRecording.mockRejectedValue(new NotFoundException());

      await expect(
        recordingService.start(SOCKET, user, MEETING_ID, emit),
      ).rejects.toMatchObject({ code: 'not_found' });
      expect(aiClient.openTranscription).not.toHaveBeenCalled();
    });

    it('refuses a meeting that is not a draft', async () => {
      meetingsService.startRecording.mockRejectedValue(
        new ConflictException('This meeting has already been recorded.'),
      );

      await expect(
        recordingService.start(SOCKET, user, MEETING_ID, emit),
      ).rejects.toMatchObject({ code: 'not_allowed' });
    });

    it('puts the status back when the ai-service is unavailable', async () => {
      aiClient.openTranscription.mockRejectedValue(
        new AiServiceUnavailableError('down'),
      );

      await expect(
        recordingService.start(SOCKET, user, MEETING_ID, emit),
      ).rejects.toMatchObject({ code: 'ai_unavailable' });
      expect(meetingsService.cancelRecording).toHaveBeenCalledWith(
        MEETING_ID,
        'draft',
      );
    });

    it('passes the ai-service error code through (e.g. Speechmatics quota)', async () => {
      aiClient.openTranscription.mockRejectedValue(
        new AiTranscriptionError('quota_exceeded', 'Quota exceeded'),
      );

      await expect(
        recordingService.start(SOCKET, user, MEETING_ID, emit),
      ).rejects.toMatchObject({ code: 'quota_exceeded' });
    });

    it('refuses a second recording on the same socket', async () => {
      await recordingService.start(SOCKET, user, MEETING_ID, emit);

      await expect(
        recordingService.start(SOCKET, user, MEETING_ID, emit),
      ).rejects.toMatchObject({ code: 'already_recording' });
    });
  });

  describe('while recording', () => {
    beforeEach(() => recordingService.start(SOCKET, user, MEETING_ID, emit));

    it('forwards PCM chunks and ignores anything else', () => {
      const chunk = Buffer.alloc(3200);
      recordingService.audio(SOCKET, chunk);
      recordingService.audio(SOCKET, 'not audio');
      recordingService.audio(SOCKET, Buffer.alloc(0));

      expect(stream.sendAudio).toHaveBeenCalledTimes(1);
      expect(stream.sendAudio).toHaveBeenCalledWith(chunk);
    });

    it('saves only final segments, then sends them with their id', async () => {
      handlers.onTranscript({ ...final, type: 'partial', text: 'Bonjour' });
      handlers.onTranscript(final);
      await flush();

      expect(transcriptsService.saveFinal).toHaveBeenCalledTimes(1);
      expect(transcriptsService.saveFinal).toHaveBeenCalledWith(
        MEETING_ID,
        final,
      );
      expect(emit.transcript).toHaveBeenNthCalledWith(1, {
        ...final,
        type: 'partial',
        text: 'Bonjour',
      });
      expect(emit.transcript).toHaveBeenNthCalledWith(2, {
        ...final,
        id: 'segment-id',
      });
    });

    it('stop: waits for the last finals, then recording → processing', async () => {
      // The last final arrives while the ai-service is stopping
      stream.stop.mockImplementation(() => {
        handlers.onTranscript(final);
        return Promise.resolve();
      });

      const result = await recordingService.stop(SOCKET);

      expect(transcriptsService.saveFinal).toHaveBeenCalledTimes(1);
      expect(meetingsService.finishRecording).toHaveBeenCalledWith(
        MEETING_ID,
        'processing',
      );
      expect(result.status).toBe('processing');
      // The extraction starts in the background, after the status change
      expect(extractionService.startInBackground).toHaveBeenCalledWith(
        MEETING_ID,
      );
      await expect(recordingService.stop(SOCKET)).rejects.toMatchObject({
        code: 'not_recording',
      });
    });

    it('browser disconnect with nothing saved → error', async () => {
      await recordingService.disconnect(SOCKET);

      expect(stream.close).toHaveBeenCalled();
      expect(meetingsService.finishRecording).toHaveBeenCalledWith(
        MEETING_ID,
        'error',
      );
      // Nothing to extract
      expect(extractionService.startInBackground).not.toHaveBeenCalled();
    });

    it('browser disconnect after some segments → processing (keeps them), then extraction', async () => {
      handlers.onTranscript(final);
      await recordingService.disconnect(SOCKET);

      expect(meetingsService.finishRecording).toHaveBeenCalledWith(
        MEETING_ID,
        'processing',
      );
      expect(extractionService.startInBackground).toHaveBeenCalledWith(
        MEETING_ID,
      );
    });

    it('ai-service error: tells the browser and ends the recording once', async () => {
      handlers.onError('quota_exceeded', 'Quota exceeded');
      handlers.onClose();
      await flush();

      expect(emit.error).toHaveBeenCalledWith(
        'quota_exceeded',
        'Quota exceeded',
      );
      expect(stream.close).toHaveBeenCalledTimes(1);
      expect(meetingsService.finishRecording).toHaveBeenCalledTimes(1);
      expect(meetingsService.finishRecording).toHaveBeenCalledWith(
        MEETING_ID,
        'error',
      );
    });
  });
});
