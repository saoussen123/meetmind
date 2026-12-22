"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useWorkspace } from "@/components/layout/WorkspaceProvider";
import DeleteMeetingModal from "@/components/meetings/DeleteMeetingModal";
import EditMeetingModal from "@/components/meetings/EditMeetingModal";
import ExtractionStatus from "@/components/meetings/ExtractionStatus";
import LiveTranscript from "@/components/meetings/LiveTranscript";
import MeetingResults from "@/components/meetings/MeetingResults";
import Recorder from "@/components/meetings/Recorder";
import ManagerOnlyNote from "@/components/ui/ManagerOnlyNote";
import StatusBadge from "@/components/ui/StatusBadge";
import { ApiError, getMeeting, getTranscript } from "@/lib/api";
import { clearSession } from "@/lib/auth";
import { formatRelativeDateTime, formatShortDate, plural } from "@/lib/dates";
import { formatDuration, languageLabel, notifyMeetingsChanged } from "@/lib/meetings";
import { formatParticipants } from "@/lib/participants";
import type { ApiMeeting, TranscriptSegment } from "@/types";

// While the AI extraction runs ("processing"), the meeting is re-read this often
const POLL_MS = 3000;

type LoadState =
    | { status: "loading" }
    | { status: "not_found" }
    | { status: "error"; message: string }
    | { status: "ready"; meeting: ApiMeeting };

const backLink = (
    <Link href="/meetings" className="inline-flex w-fit items-center gap-1.5 text-sm font-semibold">
        <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <path d="m15 18-6-6 6-6" />
        </svg>
        Meetings
    </Link>
);

function MeetingDetails() {
    const router = useRouter();
    const { id } = useParams<{ id: string }>();
    const [state, setState] = useState<LoadState>({ status: "loading" });
    const [attempt, setAttempt] = useState(0);
    // Why the last recording stopped on its own (shown above the recorder / transcript)
    const [notice, setNotice] = useState("");
    // ?edit=participants (link of the review page: an assignee has no email) opens the edit form
    const searchParams = useSearchParams();
    const openEdit = searchParams.get("edit") === "participants";
    // Edit, delete, record and extraction belong to the project manager
    const { isManager } = useWorkspace();
    const [modal, setModal] = useState<"edit" | "delete" | null>(openEdit && isManager ? "edit" : null);

    // The query is only read once: a reload does not reopen the form
    useEffect(() => {
        if (openEdit) router.replace(`/meetings/${id}`, { scroll: false });
    }, [openEdit, id, router]);
    const [saved, setSaved] = useState(false); // "Meeting updated." after an edit

    useEffect(() => {
        let cancelled = false;

        getMeeting(id)
            .then((meeting) => {
                if (!cancelled) setState({ status: "ready", meeting });
            })
            .catch((error: unknown) => {
                if (cancelled) return;
                if (error instanceof ApiError && error.status === 401) {
                    clearSession();
                    router.replace("/login");
                    return;
                }
                // 404: unknown meeting or someone else's · 400: the id is not a uuid
                if (error instanceof ApiError && (error.status === 404 || error.status === 400)) {
                    setState({ status: "not_found" });
                    return;
                }
                setState({
                    status: "error",
                    message: error instanceof ApiError ? error.message : "Something went wrong. Please try again.",
                });
            });

        return () => {
            cancelled = true;
        };
    }, [id, router, attempt]);

    // "processing": wait for the extraction to end ("to_review" or "error") without a reload
    const processingId = state.status === "ready" && state.meeting.status === "processing" ? state.meeting.id : null;
    useEffect(() => {
        if (!processingId) return;
        const timer = setInterval(() => {
            getMeeting(processingId)
                .then((meeting) => {
                    if (meeting.status !== "processing") {
                        setState({ status: "ready", meeting });
                        notifyMeetingsChanged(); // sidebar badge ("to_review")
                    }
                })
                .catch(() => undefined); // a missed poll is retried 3 s later
        }, POLL_MS);
        return () => clearInterval(timer);
    }, [processingId]);

    useEffect(() => {
        if (!saved) return;
        const timer = setTimeout(() => setSaved(false), 4000);
        return () => clearTimeout(timer);
    }, [saved]);

    // Expired session during an edit / delete
    function logout() {
        clearSession();
        router.replace("/login");
    }

    if (state.status === "loading") {
        return (
            <div className="card px-5 py-10 text-center">
                <p role="status" className="text-[15px] text-muted">
                    Loading the meeting…
                </p>
            </div>
        );
    }

    if (state.status === "not_found") {
        return (
            <div className="card flex flex-col items-center gap-3 px-5 py-12 text-center">
                <p className="text-[17px] font-bold text-ink">Meeting not found</p>
                <p className="max-w-[420px] text-[15px] text-muted">It may have been deleted, or the link is wrong.</p>
                <Link href="/meetings" className="btn-outline mt-2">
                    Back to meetings
                </Link>
            </div>
        );
    }

    if (state.status === "error") {
        return (
            <div role="alert" className="card flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                <p className="text-[15px] font-medium text-danger">{state.message}</p>
                <button
                    type="button"
                    onClick={() => {
                        setState({ status: "loading" });
                        setAttempt((n) => n + 1);
                    }}
                    className="btn-outline"
                >
                    Retry
                </button>
            </div>
        );
    }

    const { meeting } = state;
    // "error" without a message: the recording failed before anything was transcribed (record again).
    // With a message, the extraction failed: the transcript is saved, the extraction is retried instead.
    const extractionFailed = meeting.status === "error" && Boolean(meeting.errorMessage);
    const recordable = meeting.status === "draft" || (meeting.status === "error" && !extractionFailed);
    const showResults = meeting.status === "to_review" || meeting.status === "done";
    const participants = meeting.participants ?? []; // absent from a backend that predates the column

    return (
        <div className="flex flex-col gap-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex min-w-0 flex-col gap-2">
                    <div className="flex flex-wrap items-center gap-3">
                        <h1 className="page-title">{meeting.title}</h1>
                        <StatusBadge status={meeting.status} />
                    </div>
                    <p className="page-subtitle">
                        {meeting.meetingDate && <>{formatShortDate(meeting.meetingDate)} · </>}
                        Created {formatRelativeDateTime(meeting.createdAt)} · {languageLabel(meeting.language)}
                        {meeting.durationSeconds !== null && (
                            <>
                                {" · "}
                                <span className="font-mono text-[15px]">{formatDuration(meeting.durationSeconds)}</span>
                            </>
                        )}
                        {participants.length > 0 && <> · {plural(participants.length, "participant")}</>}
                    </p>
                    {participants.length > 0 && <p className="text-sm text-muted">{formatParticipants(participants)}</p>}
                    {meeting.trelloBoardUrl && (
                        <a
                            href={meeting.trelloBoardUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="w-fit text-sm font-semibold text-accent hover:text-accent-hover hover:underline"
                        >
                            Open board in Trello ↗
                        </a>
                    )}
                </div>

                {isManager && (
                    <div className="flex shrink-0 gap-3">
                        <button type="button" onClick={() => setModal("edit")} className="btn-outline">
                            Edit
                        </button>
                        <button type="button" onClick={() => setModal("delete")} className="btn-danger-outline">
                            Delete
                        </button>
                    </div>
                )}
            </div>

            <p role="status" className={saved ? "rounded-btn bg-status-done-bg px-4 py-2.5 text-sm font-medium text-status-done-text" : "sr-only"}>
                {saved ? "Meeting updated." : ""}
            </p>

            {notice && (
                <p role="alert" className="rounded-btn bg-danger-soft px-4 py-2.5 text-sm font-medium text-danger">
                    {notice}
                </p>
            )}

            {recordable && !isManager && (
                <div className="card flex flex-col items-center gap-2 px-5 py-8 text-center">
                    <p className="text-[15px] text-muted">This meeting has not been recorded yet.</p>
                    <ManagerOnlyNote />
                </div>
            )}

            {recordable && isManager && (
                <>
                    {meeting.status === "error" && !notice && (
                        <p className="text-[15px] text-muted">The previous recording failed before anything was transcribed. You can record again.</p>
                    )}
                    <Recorder
                        meeting={meeting}
                        onEnded={({ error }) => {
                            setNotice(error ?? "");
                            setAttempt((n) => n + 1); // reload: new status, duration, transcript
                        }}
                    />
                </>
            )}

            {meeting.status === "recording" && (
                <div className="card px-5 py-8 text-center">
                    <p className="text-[15px] text-muted">This meeting is being recorded in another tab or window.</p>
                </div>
            )}

            {(meeting.status === "processing" || extractionFailed) && (
                <ExtractionStatus
                    meeting={meeting}
                    onUnauthorized={logout}
                    onStarted={(updated) => {
                        setNotice("");
                        setState({ status: "ready", meeting: updated });
                    }}
                />
            )}

            {showResults && <MeetingResults meeting={meeting} />}

            {!recordable && meeting.status !== "recording" && <SavedTranscript meeting={meeting} reloadKey={attempt} />}

            <EditMeetingModal
                meeting={modal === "edit" ? meeting : null}
                onClose={() => setModal(null)}
                onUnauthorized={logout}
                onSaved={(updated) => {
                    setModal(null);
                    setState({ status: "ready", meeting: updated });
                    setSaved(true);
                    notifyMeetingsChanged();
                }}
            />
            <DeleteMeetingModal
                meeting={modal === "delete" ? meeting : null}
                onClose={() => setModal(null)}
                onUnauthorized={logout}
                onDeleted={() => {
                    notifyMeetingsChanged();
                    router.replace("/meetings");
                }}
            />
        </div>
    );
}

// The final segments saved during the recording (GET /meetings/:id/transcript)
function SavedTranscript({ meeting, reloadKey }: { meeting: ApiMeeting; reloadKey: number }) {
    const [segments, setSegments] = useState<TranscriptSegment[] | null>(null);
    const [error, setError] = useState("");

    useEffect(() => {
        let cancelled = false;
        getTranscript(meeting.id)
            .then((result) => {
                if (!cancelled) setSegments(result);
            })
            .catch((err: unknown) => {
                if (!cancelled) setError(err instanceof ApiError ? err.message : "The transcript could not be loaded.");
            });
        return () => {
            cancelled = true;
        };
    }, [meeting.id, reloadKey]);

    return (
        <section aria-labelledby="transcript-title" className="card flex flex-col gap-4 p-6 sm:p-7">
            <h2 id="transcript-title" className="text-lg font-bold text-ink">
                Transcript
            </h2>

            {error ? (
                <p role="alert" className="text-[15px] font-medium text-danger">
                    {error}
                </p>
            ) : segments === null ? (
                <p role="status" className="text-[15px] text-muted">
                    Loading the transcript…
                </p>
            ) : (
                <LiveTranscript
                    lines={segments.map((s) => ({ key: s.id, speaker: s.speaker, text: s.text, startTime: s.startTime }))}
                    emptyText="Nothing was transcribed during this recording."
                />
            )}
        </section>
    );
}

export default function MeetingDetailsPage() {
    return (
        <div className="flex flex-col gap-6">
            {backLink}
            {/* useParams needs a Suspense boundary with cacheComponents (the id is only known at request time) */}
            <Suspense fallback={<p role="status" className="text-[15px] text-muted">Loading…</p>}>
                <MeetingDetails />
            </Suspense>
        </div>
    );
}
