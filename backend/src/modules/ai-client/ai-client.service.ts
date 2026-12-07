import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import WebSocket from 'ws';

// Protocol of ai-service WS /ws/transcribe (see ai-service/README.md)

export type AiTranscriptEvent = {
  type: 'partial' | 'final';
  text: string;
  speaker: string | null;
  startTime: number;
  endTime: number;
};

export type TranscriptionParams = {
  meetingId: string;
  language: string;
  sampleRate: number;
};

export type TranscriptionHandlers = {
  onTranscript: (event: AiTranscriptEvent) => void;
  // Fatal error reported by the ai-service (Speechmatics error, quota…) after the start
  onError: (code: string, message: string) => void;
  // The connection dropped without "end" and without close() from our side
  onClose: () => void;
};

// The ai-service is down, refused the secret, or is misconfigured
export class AiServiceUnavailableError extends Error {}

// The ai-service answered the start with an error (e.g. Speechmatics quota, busy)
export class AiTranscriptionError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

const SECRET_HEADER = 'X-AI-Service-Secret';
// Covers the Speechmatics handshake done by the ai-service before "started"
const START_TIMEOUT_MS = 15_000;
// The ai-service waits up to 15 s for the last finals after "stop"
const STOP_TIMEOUT_MS = 20_000;

type AiMessage =
  | { type: 'started' | 'end' }
  | { type: 'error'; code: string; message: string }
  | AiTranscriptEvent;

function parse(data: WebSocket.RawData): AiMessage | null {
  const buffer = Array.isArray(data)
    ? Buffer.concat(data)
    : Buffer.isBuffer(data)
      ? data
      : Buffer.from(data);
  try {
    return JSON.parse(buffer.toString('utf8')) as AiMessage;
  } catch {
    return null;
  }
}

// One open transcription: audio goes in, events come out through the handlers
export class AiTranscriptionStream {
  private ended = false;
  private closedByUs = false;
  private resolveEnd: (() => void) | null = null;

  constructor(
    private readonly ws: WebSocket,
    handlers: TranscriptionHandlers,
  ) {
    ws.on('message', (data, isBinary) => {
      if (isBinary) return;
      const message = parse(data);
      if (!message) return;
      if (message.type === 'partial' || message.type === 'final') {
        handlers.onTranscript(message);
      } else if (message.type === 'error') {
        handlers.onError(message.code, message.message);
      } else if (message.type === 'end') {
        this.ended = true;
        this.resolveEnd?.();
      }
    });
    ws.on('close', () => {
      this.resolveEnd?.();
      if (!this.ended && !this.closedByUs) handlers.onClose();
    });
    // Errors are followed by "close"; without a listener they would crash the process
    ws.on('error', () => undefined);
  }

  sendAudio(chunk: Buffer): void {
    if (this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(chunk);
    }
  }

  // Ends the audio and waits for the last final segments ("end"), then closes
  async stop(): Promise<void> {
    if (this.ws.readyState === WebSocket.OPEN) {
      const ended = new Promise<void>((resolve) => (this.resolveEnd = resolve));
      this.ws.send(JSON.stringify({ type: 'stop' }));
      let timer: NodeJS.Timeout | undefined;
      const timeout = new Promise<void>((resolve) => {
        timer = setTimeout(resolve, STOP_TIMEOUT_MS);
      });
      await Promise.race([ended, timeout]);
      clearTimeout(timer);
    }
    this.close();
  }

  // Immediate close: the ai-service then closes the Speechmatics session
  close(): void {
    this.closedByUs = true;
    if (
      this.ws.readyState === WebSocket.OPEN ||
      this.ws.readyState === WebSocket.CONNECTING
    ) {
      this.ws.close();
    }
  }
}

@Injectable()
export class AiClientService {
  private readonly logger = new Logger(AiClientService.name);

  constructor(private readonly config: ConfigService) {}

  // Resolves once the ai-service has opened its Speechmatics session ("started")
  openTranscription(
    params: TranscriptionParams,
    handlers: TranscriptionHandlers,
  ): Promise<AiTranscriptionStream> {
    const baseUrl = this.config.get<string>(
      'AI_SERVICE_URL',
      'ws://localhost:8000',
    );
    const secret = this.config.get<string>('AI_SERVICE_SECRET');
    if (!secret) {
      return Promise.reject(
        new AiServiceUnavailableError('AI_SERVICE_SECRET is not set'),
      );
    }

    return new Promise((resolve, reject) => {
      const ws = new WebSocket(`${baseUrl.replace(/\/$/, '')}/ws/transcribe`, {
        headers: { [SECRET_HEADER]: secret },
        handshakeTimeout: 5_000,
      });
      let settled = false;
      const fail = (error: Error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        ws.removeAllListeners();
        ws.on('error', () => undefined);
        ws.terminate();
        reject(error);
      };
      const timer = setTimeout(
        () => fail(new AiServiceUnavailableError('ai-service start timed out')),
        START_TIMEOUT_MS,
      );

      ws.on('unexpected-response', (_req, res) => {
        // 403: the ai-service refused the shared secret
        this.logger.error(
          `ai-service refused the connection (HTTP ${res.statusCode}): check AI_SERVICE_SECRET`,
        );
        fail(
          new AiServiceUnavailableError('ai-service refused the connection'),
        );
      });
      ws.on('error', (error) => {
        this.logger.warn(`ai-service unreachable: ${error.message}`);
        fail(new AiServiceUnavailableError('ai-service unreachable'));
      });
      ws.on('close', () =>
        fail(new AiServiceUnavailableError('ai-service closed the connection')),
      );
      ws.on('open', () =>
        ws.send(JSON.stringify({ type: 'start', ...params })),
      );
      ws.once('message', (data) => {
        const message = parse(data);
        if (message?.type === 'started') {
          settled = true;
          clearTimeout(timer);
          ws.removeAllListeners();
          resolve(new AiTranscriptionStream(ws, handlers));
        } else if (message?.type === 'error') {
          fail(new AiTranscriptionError(message.code, message.message));
        } else {
          fail(new AiServiceUnavailableError('Unexpected ai-service answer'));
        }
      });
    });
  }
}
