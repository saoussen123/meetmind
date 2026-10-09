"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

const LANGUAGES = [
    { value: "fr", label: "French" },
    { value: "en", label: "English" },
    { value: "ar", label: "Arabic" },
];

const STEPS = [
    { title: "Recording", description: "Waiting for your recording" },
    { title: "Transcription", description: "Speech becomes text" },
    { title: "Extraction", description: "Summary, decisions, tasks" },
    { title: "Your validation", description: "You approve before sending" },
];

// Browsers record in different formats: Chrome/Edge/Safari support mp4, Firefox only webm
const RECORDING_FORMATS = [
    { mimeType: "audio/mp4", extension: ".m4a" },
    { mimeType: "audio/webm", extension: ".webm" },
];

function formatMb(bytes: number) {
    return (bytes / (1024 * 1024)).toFixed(1);
}

function formatDuration(seconds: number) {
    const minutes = Math.floor(seconds / 60);
    return `${String(minutes).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}

export default function NewMeetingPage() {
    const router = useRouter();

    const [title, setTitle] = useState("");
    const [date, setDate] = useState("");
    const [language, setLanguage] = useState("fr");
    const [participants, setParticipants] = useState<string[]>([]);
    const [participantInput, setParticipantInput] = useState("");
    const [file, setFile] = useState<File | null>(null);
    const [isRecording, setIsRecording] = useState(false);
    const [elapsed, setElapsed] = useState(0);
    const [progress, setProgress] = useState<number | null>(null);
    const [error, setError] = useState("");

    const recorderRef = useRef<MediaRecorder | null>(null);
    const streamRef = useRef<MediaStream | null>(null);
    const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
    const chunksRef = useRef<Blob[]>([]);
    const formatRef = useRef(RECORDING_FORMATS[0]);

    const isUploading = progress !== null;

    // Release the microphone if the user leaves the page while recording
    useEffect(() => {
        return () => {
            if (timerRef.current) clearInterval(timerRef.current);
            streamRef.current?.getTracks().forEach((track) => track.stop());
        };
    }, []);

    async function startRecording() {
        // Checked first: the recording is sent as soon as it stops
        if (!title.trim() || !date) {
            setError("Please fill in the title and the date before recording.");
            return;
        }
        if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
            setError("Your browser does not support audio recording.");
            return;
        }

        let stream: MediaStream;
        try {
            stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        } catch {
            setError("Microphone access was denied.");
            return;
        }

        const format = RECORDING_FORMATS.find((f) => MediaRecorder.isTypeSupported(f.mimeType)) ?? RECORDING_FORMATS[1];
        const recorder = new MediaRecorder(stream, { mimeType: format.mimeType });
        const chunks: Blob[] = [];

        recorder.ondataavailable = (event) => {
            if (event.data.size > 0) chunks.push(event.data);
        };

        streamRef.current = stream;
        recorderRef.current = recorder;
        chunksRef.current = chunks;
        formatRef.current = format;
        recorder.start();

        setError("");
        setFile(null);
        setProgress(null);
        setElapsed(0);
        setIsRecording(true);
        timerRef.current = setInterval(() => setElapsed((s) => s + 1), 1000);
    }

    function stopRecording() {
        const recorder = recorderRef.current;
        if (!recorder) return;

        // Registered here (not in startRecording) so sendRecording sees the latest title, date and participants
        recorder.addEventListener(
            "stop",
            () => {
                const format = formatRef.current;
                const blob = new Blob(chunksRef.current, { type: format.mimeType });
                const today = new Date().toISOString().slice(0, 10);
                const recording = new File([blob], `recording-${today}${format.extension}`, { type: format.mimeType });

                streamRef.current?.getTracks().forEach((track) => track.stop());
                setFile(recording);
                sendRecording(recording);
            },
            { once: true },
        );

        recorder.stop();
        if (timerRef.current) clearInterval(timerRef.current);
        setIsRecording(false);
    }

    function removeFile() {
        setFile(null);
        setProgress(null);
    }

    function addParticipant() {
        const value = participantInput.trim().replace(/,$/, "");
        if (value && !participants.includes(value)) {
            setParticipants([...participants, value]);
        }
        setParticipantInput("");
    }

    function handleParticipantKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
        if (e.key === "Enter" || e.key === ",") {
            e.preventDefault();
            addParticipant();
        } else if (e.key === "Backspace" && !participantInput && participants.length > 0) {
            setParticipants(participants.slice(0, -1));
        }
    }

    function sendRecording(recording: File) {
        if (!title.trim() || !date) {
            setError("Please fill in the title and the date, then retry.");
            return;
        }

        setError("");

        const formData = new FormData();
        formData.append("title", title.trim());
        formData.append("date", date);
        formData.append("language", language);
        formData.append("participants", JSON.stringify(participants));
        formData.append("file", recording);

        // XMLHttpRequest instead of fetch so we can follow the upload progress
        const xhr = new XMLHttpRequest();
        xhr.open("POST", API_URL + "/meetings");
        // TODO: add the JWT once lib/auth.ts exists
        // xhr.setRequestHeader("Authorization", `Bearer ${token}`);

        xhr.upload.onprogress = (event) => {
            if (event.lengthComputable) {
                setProgress(Math.round((event.loaded / event.total) * 100));
            }
        };
        xhr.onload = () => {
            if (xhr.status >= 200 && xhr.status < 300) {
                router.push("/meetings");
            } else {
                setProgress(null);
                setError("Sending the recording failed. Please try again.");
            }
        };
        xhr.onerror = () => {
            setProgress(null);
            setError("Unable to reach the server.");
        };

        setProgress(0);
        xhr.send(formData);
    }

    const recordingStepDescription = isUploading
        ? `In progress · ${progress} %`
        : file
          ? "Not sent yet"
          : STEPS[0].description;

    return (
        <div className="mx-auto flex max-w-[1300px] flex-col gap-6 px-5 py-8 sm:px-10">
            <div className="flex flex-col gap-2">
                <Link href="/meetings" className="inline-flex w-fit items-center gap-1.5 text-sm font-semibold">
                    <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                        <path d="m15 18-6-6 6-6" />
                    </svg>
                    Meetings
                </Link>
                <h1 className="page-title">New meeting</h1>
                <p className="page-subtitle">Add the details and the recording. The analysis starts automatically once the recording is sent.</p>
            </div>

            <div className="flex flex-col items-start gap-6 lg:flex-row">
                {/* ===== Form ===== */}
                <div className="card w-full flex-1 overflow-hidden">
                    <section className="flex flex-col gap-4 border-b border-line p-6 sm:p-7">
                        <h2 className="text-lg font-bold text-ink">Details</h2>

                        <div className="flex flex-col gap-2">
                            <label htmlFor="title" className="label">Meeting title *</label>
                            <input
                                id="title"
                                value={title}
                                onChange={(e) => setTitle(e.target.value)}
                                placeholder="Sprint planning – week 43"
                                className="input"
                            />
                        </div>

                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <div className="flex flex-col gap-2">
                                <label htmlFor="date" className="label">Date *</label>
                                <input id="date" type="date" value={date} onChange={(e) => setDate(e.target.value)} className="input" />
                            </div>
                            <div className="flex flex-col gap-2">
                                <label htmlFor="language" className="label">Spoken language</label>
                                <select id="language" value={language} onChange={(e) => setLanguage(e.target.value)} className="input">
                                    {LANGUAGES.map((lang) => (
                                        <option key={lang.value} value={lang.value}>
                                            {lang.label}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </div>

                        <div className="flex flex-col gap-2">
                            <label htmlFor="participants" className="label">Participants</label>
                            <div className="flex min-h-[46px] flex-wrap items-center gap-2 rounded-btn border border-line-strong bg-surface px-2 py-1.5 focus-within:border-violet focus-within:ring-[3px] focus-within:ring-status-processing-bg">
                                {participants.map((participant) => (
                                    <span key={participant} className="inline-flex items-center gap-1.5 rounded-badge bg-violet-soft px-2.5 py-1 text-sm font-semibold text-ink">
                                        {participant}
                                        <button
                                            type="button"
                                            onClick={() => setParticipants(participants.filter((p) => p !== participant))}
                                            aria-label={`Remove ${participant}`}
                                            className="text-muted hover:text-ink"
                                        >
                                            ×
                                        </button>
                                    </span>
                                ))}
                                <input
                                    id="participants"
                                    value={participantInput}
                                    onChange={(e) => setParticipantInput(e.target.value)}
                                    onKeyDown={handleParticipantKeyDown}
                                    onBlur={addParticipant}
                                    placeholder="Add an email…"
                                    className="min-w-[160px] flex-1 bg-transparent px-1.5 text-[15px] text-ink placeholder:text-muted focus:outline-none"
                                />
                            </div>
                        </div>
                    </section>

                    <section className="flex flex-col gap-4 p-6 sm:p-7">
                        <h2 className="text-lg font-bold text-ink">Recording</h2>

                        <div
                            className={`flex flex-col items-center gap-3 rounded-card border border-dashed px-5 py-10 text-center transition ${
                                isRecording ? "border-brand-red bg-status-error-bg" : "border-line-strong bg-subtle"
                            }`}
                        >
                            <span
                                className={`flex h-[52px] w-[52px] items-center justify-center rounded-card ${
                                    isRecording ? "bg-brand-red text-white" : "bg-violet-soft text-ink"
                                }`}
                            >
                                <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                    <rect x="9" y="3" width="6" height="11" rx="3" />
                                    <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
                                </svg>
                            </span>

                            {isRecording ? (
                                <>
                                    <p className="flex items-center gap-2 text-[17px] font-bold text-ink">
                                        <span aria-hidden="true" className="h-2.5 w-2.5 animate-pulse rounded-full bg-brand-red" />
                                        Recording…
                                    </p>
                                    <p role="timer" className="font-mono text-2xl text-ink">{formatDuration(elapsed)}</p>
                                    <button type="button" onClick={stopRecording} className="btn-outline">
                                        <span aria-hidden="true" className="h-3 w-3 rounded-[2px] bg-brand-red" />
                                        Stop recording
                                    </button>
                                </>
                            ) : (
                                <>
                                    <p className="text-[17px] font-bold text-ink">Record your meeting</p>
                                    <button type="button" onClick={startRecording} disabled={isUploading} className="btn-outline disabled:opacity-60">
                                        <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-brand-red" />
                                        {file ? "Record again" : "Start recording"}
                                    </button>
                                </>
                            )}
                        </div>

                        {file && (
                            <div className="card flex items-center gap-4 p-4">
                                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-btn bg-aubergine text-white">
                                    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                        <path d="M9 18V5l12-2v13" />
                                        <circle cx="6" cy="18" r="3" />
                                        <circle cx="18" cy="16" r="3" />
                                    </svg>
                                </span>
                                <div className="flex min-w-0 flex-1 flex-col gap-2">
                                    <div className="flex items-baseline justify-between gap-3">
                                        <span className="truncate font-mono text-sm text-ink">{file.name}</span>
                                        <span className="shrink-0 font-mono text-xs text-muted">
                                            {isUploading
                                                ? `${formatMb((file.size * progress) / 100)} / ${formatMb(file.size)} MB · ${progress} %`
                                                : `${formatMb(file.size)} MB`}
                                        </span>
                                    </div>
                                    <div className="h-1.5 overflow-hidden rounded-full bg-line">
                                        <div className="h-full rounded-full bg-violet transition-[width]" style={{ width: `${progress ?? 0}%` }} />
                                    </div>
                                </div>
                                <button type="button" onClick={removeFile} disabled={isUploading} aria-label="Delete recording" className="text-muted hover:text-ink disabled:opacity-40">
                                    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                                        <path d="M6 6l12 12M18 6 6 18" />
                                    </svg>
                                </button>
                            </div>
                        )}

                        {error && (
                            <p role="alert" className="flex items-center justify-between gap-3 rounded-btn bg-status-error-bg px-4 py-2.5 text-sm font-medium text-status-error-text">
                                {error}
                                {file && !isUploading && !isRecording && (
                                    <button type="button" onClick={() => sendRecording(file)} className="shrink-0 font-bold underline">
                                        Retry
                                    </button>
                                )}
                            </p>
                        )}
                    </section>
                </div>

                {/* ===== What happens next ===== */}
                <aside className="card flex w-full flex-col gap-5 p-6 lg:w-[350px]">
                    <h2 className="text-lg font-bold text-ink">What happens next</h2>

                    <ol className="flex flex-col">
                        {STEPS.map((step, index) => {
                            const active = index === 0;
                            const isLast = index === STEPS.length - 1;

                            return (
                                <li key={step.title} className="relative flex gap-3.5 pb-5 last:pb-0">
                                    {!isLast && <span aria-hidden="true" className="absolute top-8 bottom-1 left-[13px] w-px bg-line-strong" />}
                                    <span
                                        className={`relative flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                                            active ? "bg-violet text-white" : "border border-line-strong bg-surface text-muted"
                                        }`}
                                    >
                                        {index + 1}
                                    </span>
                                    <div className="flex flex-col">
                                        <span className="text-[15px] font-bold text-ink">{step.title}</span>
                                        <span className="text-sm text-muted">{active ? recordingStepDescription : step.description}</span>
                                    </div>
                                </li>
                            );
                        })}
                    </ol>

                    <p className="flex gap-3 rounded-card bg-violet-soft p-4 text-sm text-ink">
                        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mt-0.5 shrink-0">
                            <path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z" />
                            <path d="m9 12 2 2 4-4" />
                        </svg>
                        No task is sent to Trello without your approval.
                    </p>
                </aside>
            </div>
        </div>
    );
}
