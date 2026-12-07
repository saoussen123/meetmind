import { io, type Socket } from "socket.io-client";
import { API_URL } from "@/lib/api";
import { getToken } from "@/lib/auth";
import type { ApiMeeting, LiveTranscriptEvent } from "@/types";

// Live recording: microphone → AudioWorklet (PCM 16 kHz) → backend socket.io /recording
// → ai-service → Speechmatics. Transcript events come back on the same socket.

const SAMPLE_RATE = 16000;
const WORKLET_URL = "/audio/pcm-recorder.worklet.js";
// The backend waits for the ai-service (Speechmatics handshake) before acknowledging
const START_TIMEOUT_MS = 25_000;
// After "stop" the last finals are flushed and saved
const STOP_TIMEOUT_MS = 30_000;

export type RecordingErrorCode =
    | "mic_denied"
    | "mic_not_found"
    | "mic_error"
    | "unsupported"
    | "unauthorized"
    | "backend_unreachable"
    | "connection_lost"
    | "ai_unavailable"
    | "timeout"
    | (string & {}); // other codes from the backend / ai-service (not_allowed, busy, quota_exceeded…)

export class RecordingFailure extends Error {
    constructor(
        readonly code: RecordingErrorCode,
        message: string,
    ) {
        super(message);
    }
}

const MESSAGES: Record<string, string> = {
    mic_denied: "Microphone access was denied. Allow it in your browser's site settings, then try again.",
    mic_not_found: "No microphone was found. Plug one in, then try again.",
    mic_error: "The microphone could not be started. Check that no other app is using it.",
    unsupported: "This browser cannot record audio. Use a recent Chrome, Edge or Firefox.",
    unauthorized: "Your session has expired. Please sign in again.",
    backend_unreachable: "Unable to reach the server. Check your connection and try again.",
    connection_lost: "The connection was lost. The recording stopped; what was transcribed so far is saved.",
    ai_unavailable: "The transcription service is unavailable. Please try again in a moment.",
    timeout: "The server took too long to answer. Please try again.",
    busy: "Too many recordings are running at the same time. Please try again in a moment.",
    quota_exceeded: "The transcription quota has been reached. Please try again later.",
};

export function recordingErrorMessage(code: RecordingErrorCode, fallback?: string): string {
    return MESSAGES[code] ?? fallback ?? "Something went wrong. Please try again.";
}

type Ack = { ok: true; meeting: ApiMeeting } | { ok: false; code: string; message: string };

export type RecordingCallbacks = {
    onTranscript: (event: LiveTranscriptEvent) => void;
    // The recording stopped on its own (connection lost, transcription error)
    onFailure: (failure: RecordingFailure) => void;
    // Microphone level from 0 to 1, about 10 times per second
    onLevel: (level: number) => void;
};

function microphoneFailure(error: unknown): RecordingFailure {
    const name = error instanceof DOMException ? error.name : "";
    if (name === "NotAllowedError" || name === "SecurityError") return new RecordingFailure("mic_denied", MESSAGES.mic_denied);
    if (name === "NotFoundError" || name === "OverconstrainedError") return new RecordingFailure("mic_not_found", MESSAGES.mic_not_found);
    return new RecordingFailure("mic_error", MESSAGES.mic_error);
}

function connect(): Promise<Socket> {
    return new Promise((resolve, reject) => {
        const socket = io(`${API_URL}/recording`, {
            auth: { token: getToken() },
            transports: ["websocket"],
            // A dropped recording is not resumed: the user starts a new one
            reconnection: false,
            timeout: 10_000,
        });
        socket.once("connect", () => resolve(socket));
        socket.once("connect_error", (error) => {
            socket.disconnect();
            reject(
                error.message === "unauthorized"
                    ? new RecordingFailure("unauthorized", MESSAGES.unauthorized)
                    : new RecordingFailure("backend_unreachable", MESSAGES.backend_unreachable),
            );
        });
    });
}

async function emitWithAck(socket: Socket, event: string, timeoutMs: number, payload?: unknown): Promise<ApiMeeting> {
    let ack: Ack;
    try {
        ack = payload === undefined ? await socket.timeout(timeoutMs).emitWithAck(event) : await socket.timeout(timeoutMs).emitWithAck(event, payload);
    } catch {
        throw new RecordingFailure("timeout", MESSAGES.timeout);
    }
    if (!ack.ok) throw new RecordingFailure(ack.code, recordingErrorMessage(ack.code, ack.message));
    return ack.meeting;
}

export class RecordingSession {
    private stopping = false;
    private disposed = false;
    private levelTimer: ReturnType<typeof setInterval> | null = null;

    private constructor(
        private readonly socket: Socket,
        private readonly stream: MediaStream,
        private readonly context: AudioContext,
        private readonly nodes: AudioNode[],
    ) {}

    // Asks for the microphone, opens the socket, starts the recording on the backend, then streams audio
    static async start(meetingId: string, callbacks: RecordingCallbacks): Promise<{ session: RecordingSession; meeting: ApiMeeting }> {
        if (!navigator.mediaDevices?.getUserMedia || typeof AudioWorkletNode === "undefined") {
            throw new RecordingFailure("unsupported", MESSAGES.unsupported);
        }

        let stream: MediaStream;
        try {
            stream = await navigator.mediaDevices.getUserMedia({
                audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
            });
        } catch (error) {
            throw microphoneFailure(error);
        }
        const releaseMicrophone = () => stream.getTracks().forEach((track) => track.stop());

        let socket: Socket;
        try {
            socket = await connect();
        } catch (error) {
            releaseMicrophone();
            throw error;
        }

        let meeting: ApiMeeting;
        try {
            meeting = await emitWithAck(socket, "start", START_TIMEOUT_MS, { meetingId });
        } catch (error) {
            socket.disconnect();
            releaseMicrophone();
            throw error;
        }

        // Audio graph: microphone → worklet (PCM chunks) + analyser (level); a muted gain keeps the graph running
        const context = new AudioContext();
        let session: RecordingSession;
        try {
            await context.audioWorklet.addModule(WORKLET_URL);
            const source = context.createMediaStreamSource(stream);
            const recorder = new AudioWorkletNode(context, "pcm-recorder", { processorOptions: { targetSampleRate: SAMPLE_RATE } });
            const analyser = context.createAnalyser();
            analyser.fftSize = 1024;
            const mute = context.createGain();
            mute.gain.value = 0;

            source.connect(recorder);
            source.connect(analyser);
            recorder.connect(mute);
            mute.connect(context.destination);

            recorder.port.onmessage = (event: MessageEvent<ArrayBuffer>) => {
                if (socket.connected) socket.emit("audio", event.data);
            };

            session = new RecordingSession(socket, stream, context, [source, recorder, analyser, mute]);
            session.watchLevel(analyser, callbacks.onLevel);
        } catch {
            socket.disconnect(); // the backend ends the recording ("error", nothing saved)
            releaseMicrophone();
            void context.close();
            throw new RecordingFailure("mic_error", MESSAGES.mic_error);
        }

        socket.on("transcript", (event: LiveTranscriptEvent) => callbacks.onTranscript(event));
        socket.on("recording-error", ({ code, message }: { code: string; message: string }) => {
            if (session.stopping) return;
            session.dispose();
            callbacks.onFailure(new RecordingFailure(code, recordingErrorMessage(code, message)));
        });
        socket.on("disconnect", () => {
            if (session.stopping || session.disposed) return;
            session.dispose();
            callbacks.onFailure(new RecordingFailure("connection_lost", MESSAGES.connection_lost));
        });

        return { session, meeting };
    }

    // Stops the microphone, then waits for the backend to save the last segments
    async stop(): Promise<ApiMeeting> {
        this.stopping = true;
        this.stopAudio();
        try {
            return await emitWithAck(this.socket, "stop", STOP_TIMEOUT_MS);
        } finally {
            this.dispose();
        }
    }

    // Immediate teardown (page left, failure): the backend ends the recording on disconnect
    dispose(): void {
        if (this.disposed) return;
        this.disposed = true;
        this.stopAudio();
        this.socket.removeAllListeners();
        this.socket.disconnect();
    }

    private stopAudio(): void {
        if (this.levelTimer) clearInterval(this.levelTimer);
        this.levelTimer = null;
        this.nodes.forEach((node) => node.disconnect());
        this.stream.getTracks().forEach((track) => track.stop());
        if (this.context.state !== "closed") void this.context.close();
    }

    private watchLevel(analyser: AnalyserNode, onLevel: (level: number) => void): void {
        const samples = new Float32Array(analyser.fftSize);
        this.levelTimer = setInterval(() => {
            analyser.getFloatTimeDomainData(samples);
            let sum = 0;
            for (const sample of samples) sum += sample * sample;
            // RMS of speech is around 0.02–0.2: scale it to 0–1
            onLevel(Math.min(1, Math.sqrt(sum / samples.length) * 6));
        }, 100);
    }
}
