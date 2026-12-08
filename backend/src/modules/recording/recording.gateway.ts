import { Logger } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayDisconnect,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
} from '@nestjs/websockets';
import { isUUID } from 'class-validator';
import type { Namespace, Socket } from 'socket.io';
import { AuthService, AuthUser } from '../auth/auth.service';
import type { Meeting } from '../meetings/meeting.entity';
import {
  RecordingEmitter,
  RecordingError,
  RecordingService,
} from './recording.service';

// Returned to the browser as the socket.io acknowledgement
type Ack =
  { ok: true; meeting: Meeting } | { ok: false; code: string; message: string };

type AuthedSocket = Socket & { data: { user: AuthUser } };

/*
 * socket.io namespace /recording (CORS: see CorsIoAdapter in main.ts)
 *   connect with auth: { token: <JWT> }   (refused with "unauthorized" otherwise)
 *   → "start" { meetingId }   ack { ok, meeting } | { ok: false, code, message }
 *   → "audio" <binary PCM s16le mono 16 kHz>
 *   → "stop"                  ack { ok, meeting } (status "processing")
 *   ← "transcript" { type: "partial" | "final", text, speaker, startTime, endTime, id? }
 *   ← "recording-error" { code, message }
 */
@WebSocketGateway({ namespace: 'recording' })
export class RecordingGateway implements OnGatewayInit, OnGatewayDisconnect {
  private readonly logger = new Logger(RecordingGateway.name);

  constructor(
    private readonly authService: AuthService,
    private readonly recordingService: RecordingService,
  ) {}

  // Runs before the connection is accepted: no valid JWT, no socket
  afterInit(namespace: Namespace) {
    namespace.use((socket, next) => {
      const token: unknown = (socket.handshake.auth as { token?: unknown })
        ?.token;
      if (typeof token !== 'string' || !token) {
        next(new Error('unauthorized'));
        return;
      }
      this.authService
        .verifyAccessToken(token)
        .then((user) => {
          if (!user) {
            next(new Error('unauthorized'));
            return;
          }
          (socket as AuthedSocket).data.user = user;
          next();
        })
        .catch(() => next(new Error('unauthorized')));
    });
  }

  @SubscribeMessage('start')
  async start(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody() body: unknown,
  ): Promise<Ack> {
    const meetingId = (body as { meetingId?: unknown } | null)?.meetingId;
    if (typeof meetingId !== 'string' || !isUUID(meetingId)) {
      return {
        ok: false,
        code: 'invalid_request',
        message: 'A valid meetingId is required.',
      };
    }

    const emit: RecordingEmitter = {
      transcript: (event) => client.emit('transcript', event),
      error: (code, message) =>
        client.emit('recording-error', { code, message }),
    };

    try {
      const meeting = await this.recordingService.start(
        client.id,
        client.data.user,
        meetingId,
        emit,
      );
      return { ok: true, meeting };
    } catch (error) {
      return this.failure(error);
    }
  }

  @SubscribeMessage('audio')
  audio(@ConnectedSocket() client: Socket, @MessageBody() chunk: unknown) {
    this.recordingService.audio(client.id, chunk);
  }

  @SubscribeMessage('stop')
  async stop(@ConnectedSocket() client: Socket): Promise<Ack> {
    try {
      return { ok: true, meeting: await this.recordingService.stop(client.id) };
    } catch (error) {
      return this.failure(error);
    }
  }

  async handleDisconnect(client: Socket) {
    await this.recordingService.disconnect(client.id);
  }

  private failure(error: unknown): Ack {
    if (error instanceof RecordingError) {
      return { ok: false, code: error.code, message: error.message };
    }
    this.logger.error(
      'Recording failed',
      error instanceof Error ? error.stack : String(error),
    );
    return {
      ok: false,
      code: 'internal',
      message: 'Something went wrong. Please try again.',
    };
  }
}
