"use client";

import { Suspense, useCallback, useEffect, useId, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useWorkspace } from "@/components/layout/WorkspaceProvider";
import SourceQuote from "@/components/meetings/SourceQuote";
import ManagerOnlyNote from "@/components/ui/ManagerOnlyNote";
import TaskDetails from "@/components/meetings/TaskDetails";
import { ApiError, getMeeting, getMeetingResults, submitReview } from "@/lib/api";
import { clearSession } from "@/lib/auth";
import { notifyMeetingsChanged } from "@/lib/meetings";
import ReviewTrelloTarget, { type TrelloChoiceState } from "@/components/trello/ReviewTrelloTarget";
import { formatShortDate, plural } from "@/lib/dates";
import type { ApiMeeting, MeetingResults, MeetingTask, NotifySummary, ReviewAction, ReviewResult, TaskReview, TrelloSendResult } from "@/types";

type LoadState =
    | { status: "loading" }
    | { status: "not_found" }
    | { status: "error"; message: string }
    | { status: "ready"; meeting: ApiMeeting; results: MeetingResults };

// The user's choice for one proposed task; title / assignee / due date are the edited values
type Choice = { action: ReviewAction | null; title: string; assigneeName: string; dueDate: string };

const ACTIONS: { value: ReviewAction; label: string; active: string }[] = [
    { value: "approve", label: "Approve", active: "border-status-done-text bg-status-done-bg text-status-done-text" },
    { value: "edit", label: "Edit", active: "border-accent bg-accent-soft text-accent" },
    { value: "reject", label: "Reject", active: "border-danger bg-danger-soft text-danger" },
];

const cardBorder: Record<ReviewAction, string> = {
    approve: "border-status-done-dot/50",
    edit: "border-accent/50",
    reject: "border-line opacity-70",
};

function initialChoice(task: MeetingTask): Choice {
    return { action: null, title: task.title, assigneeName: task.assigneeName ?? "", dueDate: task.dueDate ?? "" };
}

// Reads the id (useParams), inside the page's Suspense boundary
function MeetingReview() {
    const { id } = useParams<{ id: string }>();
    // Approving or rejecting the proposals is for the project manager (the API answers 403 to the others)
    const { isManager } = useWorkspace();
    return (
        <div className="flex flex-col gap-6">
            <Link href={`/meetings/${id}`} className="inline-flex w-fit items-center gap-1.5 text-sm font-semibold">
                <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                    <path d="m15 18-6-6 6-6" />
                </svg>
                Back to the meeting
            </Link>
            {isManager ? (
                <ReviewContent id={id} />
            ) : (
                <div className="card flex flex-col gap-2 px-5 py-8">
                    <h1 className="page-title">Review tasks</h1>
                    <ManagerOnlyNote>Only the project manager can approve or reject the proposed tasks. You can read them on the meeting page.</ManagerOnlyNote>
                </div>
            )}
        </div>
    );
}

function ReviewContent({ id }: { id: string }) {
    const router = useRouter();
    const [state, setState] = useState<LoadState>({ status: "loading" });
    const [attempt, setAttempt] = useState(0);
    const [choices, setChoices] = useState<Record<string, Choice>>({});
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [submitError, setSubmitError] = useState("");
    // After the submit: what was approved and what happened on Trello
    const [submitted, setSubmitted] = useState<ReviewResult | null>(null);
    // Trello for this meeting only: nothing = the default board
    const [trello, setTrello] = useState<TrelloChoiceState>({ choice: {}, valid: true });

    // Expired session: same behaviour as AuthGuard (stable: used in effects of child components)
    const handleUnauthorized = useCallback(() => {
        clearSession();
        router.replace("/login");
    }, [router]);

    useEffect(() => {
        let cancelled = false;
        Promise.all([getMeeting(id), getMeetingResults(id)])
            .then(([meeting, results]) => {
                if (cancelled) return;
                setState({ status: "ready", meeting, results });
                setChoices(Object.fromEntries(results.tasks.filter((t) => t.status === "proposed").map((t) => [t.id, initialChoice(t)])));
            })
            .catch((error: unknown) => {
                if (cancelled) return;
                if (error instanceof ApiError && error.status === 401) {
                    clearSession();
                    router.replace("/login");
                    return;
                }
                if (error instanceof ApiError && (error.status === 404 || error.status === 400)) {
                    setState({ status: "not_found" });
                    return;
                }
                setState({ status: "error", message: error instanceof ApiError ? error.message : "Something went wrong. Please try again." });
            });
        return () => {
            cancelled = true;
        };
    }, [id, router, attempt]);

    if (state.status === "loading") {
        return (
            <div className="card px-5 py-10 text-center">
                <p role="status" className="text-[15px] text-muted">
                    Loading the proposals…
                </p>
            </div>
        );
    }
    if (state.status === "not_found") {
        return (
            <div className="card flex flex-col items-center gap-3 px-5 py-12 text-center">
                <p className="text-[17px] font-bold text-ink">Meeting not found</p>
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

    const { meeting, results } = state;
    const meetingHref = `/meetings/${meeting.id}`;

    if (submitted) {
        return <ReviewDone result={submitted} meetingHref={meetingHref} />;
    }

    if (meeting.status !== "to_review") {
        return (
            <div className="card flex flex-col items-center gap-3 px-5 py-12 text-center">
                <p className="text-[17px] font-bold text-ink">This meeting is not waiting for a review</p>
                <p className="max-w-[420px] text-[15px] text-muted">
                    {meeting.status === "done" ? "Its tasks have already been reviewed." : "The tasks can be reviewed once the AI has extracted them."}
                </p>
                <Link href={meetingHref} className="btn-outline mt-2">
                    Back to the meeting
                </Link>
            </div>
        );
    }

    const tasks = results.tasks.filter((t) => t.status === "proposed");
    const reviewed = tasks.filter((t) => choices[t.id]?.action).length;
    // An edited task must keep a title
    const invalidEdit = tasks.some((t) => choices[t.id]?.action === "edit" && !choices[t.id].title.trim());
    const canSubmit = reviewed === tasks.length && !invalidEdit && trello.valid && !isSubmitting;
    // Pre-filled name of a new board: "Weekly sync – Dec 21"
    const newBoardName = `${meeting.title} – ${formatShortDate(meeting.meetingDate ?? meeting.startedAt ?? meeting.createdAt)}`.slice(0, 100);

    function update(taskId: string, changes: Partial<Choice>) {
        setChoices((current) => ({ ...current, [taskId]: { ...current[taskId], ...changes } }));
    }

    // Only the tasks without a choice yet: an edit or a rejection already made is kept
    function approveAll() {
        setChoices((current) =>
            Object.fromEntries(Object.entries(current).map(([taskId, choice]) => [taskId, choice.action ? choice : { ...choice, action: "approve" }])),
        );
    }

    async function handleSubmit() {
        setSubmitError("");
        setIsSubmitting(true);
        const review: TaskReview[] = tasks.map((task) => {
            const choice = choices[task.id];
            if (choice.action !== "edit") return { id: task.id, action: choice.action as ReviewAction };
            return {
                id: task.id,
                action: "edit",
                title: choice.title.trim(),
                assigneeName: choice.assigneeName.trim() || null,
                dueDate: choice.dueDate || null,
            };
        });
        try {
            const result = await submitReview(meeting.id, review, trello.choice);
            notifyMeetingsChanged();
            setSubmitted(result);
            window.scrollTo({ top: 0 });
        } catch (err) {
            if (err instanceof ApiError && err.status === 401) {
                clearSession();
                router.replace("/login");
                return;
            }
            setSubmitError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
            setIsSubmitting(false);
        }
    }

    return (
        <div className="flex flex-col gap-6">
            <div className="flex flex-col gap-1">
                <h1 className="page-title">Review tasks</h1>
                <p className="page-subtitle">
                    {meeting.title} · Approve, edit or reject each task proposed by the AI. Only approved tasks are kept.
                </p>
            </div>

            {results.decisions.length > 0 && (
                <section aria-labelledby="decisions-title" className="card flex flex-col gap-4 p-6 sm:p-7">
                    <h2 id="decisions-title" className="text-lg font-bold text-ink">
                        Decisions
                    </h2>
                    <ul className="flex flex-col gap-4">
                        {results.decisions.map((decision) => (
                            <li key={decision.id} className="flex flex-col gap-1.5">
                                <p className="text-[15px] font-semibold text-ink">{decision.text}</p>
                                <SourceQuote>{decision.sourceQuote}</SourceQuote>
                            </li>
                        ))}
                    </ul>
                </section>
            )}

            {/* ===== Toolbar: progress + approve all ===== */}
            <div className="flex flex-wrap items-center justify-between gap-3">
                <p role="status" className="text-[15px] font-semibold text-ink">
                    {reviewed} of {tasks.length} reviewed
                </p>
                {tasks.length > 0 && (
                    <button type="button" onClick={approveAll} disabled={reviewed === tasks.length} className="btn-outline h-10 px-4 disabled:opacity-60">
                        Approve all
                    </button>
                )}
            </div>

            {tasks.length === 0 ? (
                <div className="card px-5 py-10 text-center">
                    <p className="text-[15px] text-muted">The AI did not find any task in this meeting. Submit to close the review.</p>
                </div>
            ) : (
                <ol className="flex flex-col gap-4">
                    {tasks.map((task, index) => (
                        <ReviewCard
                            key={task.id}
                            task={task}
                            number={index + 1}
                            choice={choices[task.id]}
                            participants={(meeting.participants ?? []).map((p) => p.name)}
                            onChange={(changes) => update(task.id, changes)}
                        />
                    ))}
                </ol>
            )}

            <ReviewTrelloTarget defaultBoardName={newBoardName} onChange={setTrello} onUnauthorized={handleUnauthorized} />

            {submitError && (
                <p role="alert" className="rounded-btn bg-danger-soft px-4 py-2.5 text-sm font-medium text-danger">
                    {submitError}
                </p>
            )}

            <div className="flex flex-col gap-3 border-t border-line pt-5 sm:flex-row sm:items-center sm:justify-end">
                {!canSubmit && !isSubmitting && (
                    <p className="text-sm text-muted sm:mr-auto">
                        {invalidEdit
                            ? "An edited task needs a title."
                            : reviewed < tasks.length
                              ? "Choose an action for every task to submit the review."
                              : "Choose a Trello list or a board name, or use the default board."}
                    </p>
                )}
                <Link href={meetingHref} className="btn-outline">
                    Cancel
                </Link>
                <button type="button" onClick={handleSubmit} disabled={!canSubmit} className="btn-primary disabled:opacity-60">
                    {isSubmitting ? "Submitting…" : "Submit review"}
                </button>
            </div>
        </div>
    );
}

type ReviewCardProps = {
    task: MeetingTask;
    number: number;
    choice: Choice;
    participants: string[];
    onChange: (changes: Partial<Choice>) => void;
};

function ReviewCard({ task, number, choice, participants, onChange }: ReviewCardProps) {
    const fieldId = useId();
    const titleId = `${fieldId}-heading`;

    return (
        <li aria-labelledby={titleId} className={`card flex flex-col gap-4 p-5 sm:p-6 ${choice.action ? cardBorder[choice.action] : ""}`}>
            <div className="flex flex-col gap-1.5">
                <h2 id={titleId} className={`text-base font-bold text-ink ${choice.action === "reject" ? "line-through" : ""}`}>
                    <span className="mr-2 font-mono text-sm text-muted">{number}.</span>
                    {task.title}
                </h2>
                <TaskDetails task={task} />
                {task.description && <p className="text-sm text-ink">{task.description}</p>}
                <SourceQuote>{task.sourceQuote}</SourceQuote>
            </div>

            <div role="group" aria-label={`Decision for task ${number}`} className="flex flex-wrap gap-2">
                {ACTIONS.map((action) => {
                    const active = choice.action === action.value;
                    return (
                        <button
                            key={action.value}
                            type="button"
                            aria-pressed={active}
                            onClick={() => onChange({ action: action.value })}
                            className={`h-10 rounded-btn border-[1.5px] px-4 text-sm font-bold ${
                                active ? action.active : "border-line-strong bg-surface text-ink hover:bg-subtle"
                            }`}
                        >
                            {action.label}
                        </button>
                    );
                })}
            </div>

            {choice.action === "edit" && (
                <div className="grid grid-cols-1 gap-4 rounded-card border border-line bg-subtle p-4 sm:grid-cols-2">
                    <div className="flex flex-col gap-2 sm:col-span-2">
                        <label htmlFor={`${fieldId}-title`} className="label">
                            Title *
                        </label>
                        <input
                            id={`${fieldId}-title`}
                            value={choice.title}
                            onChange={(e) => onChange({ title: e.target.value })}
                            maxLength={300}
                            aria-invalid={!choice.title.trim()}
                            className="input"
                        />
                    </div>
                    <div className="flex flex-col gap-2">
                        <label htmlFor={`${fieldId}-assignee`} className="label">
                            Assignee
                        </label>
                        {/* Free text, with the meeting's participants suggested */}
                        <input
                            id={`${fieldId}-assignee`}
                            value={choice.assigneeName}
                            onChange={(e) => onChange({ assigneeName: e.target.value })}
                            list={participants.length > 0 ? `${fieldId}-participants` : undefined}
                            maxLength={200}
                            placeholder="Nobody"
                            className="input"
                        />
                        {participants.length > 0 && (
                            <datalist id={`${fieldId}-participants`}>
                                {participants.map((p) => (
                                    <option key={p} value={p} />
                                ))}
                            </datalist>
                        )}
                    </div>
                    <div className="flex flex-col gap-2">
                        <label htmlFor={`${fieldId}-due`} className="label">
                            Due date
                        </label>
                        <input
                            id={`${fieldId}-due`}
                            type="date"
                            value={choice.dueDate}
                            onChange={(e) => onChange({ dueDate: e.target.value })}
                            className="input"
                        />
                    </div>
                </div>
            )}
        </li>
    );
}

export default function MeetingReviewPage() {
    return (
        // useParams needs a Suspense boundary with cacheComponents (the id is only known at request time)
        <Suspense fallback={<p role="status" className="text-[15px] text-muted">Loading…</p>}>
            <MeetingReview />
        </Suspense>
    );
}

// "2 people notified by email": the emails are sent in the background, after the cards
function emailSummary(notifications: NotifySummary | undefined): string | null {
    if (notifications?.status !== "queued" || notifications.recipients === 0) return null;
    const people = notifications.recipients === 1 ? "1 person" : `${notifications.recipients} people`;
    return `${people} notified by email`;
}

// "Feriel has no email — add it in the meeting participants" (the link opens the edit form)
function MissingEmails({ names, meetingHref }: { names: string[]; meetingHref: string }) {
    if (names.length === 0) return null;
    return (
        <ul className="flex flex-col gap-1 text-sm text-muted">
            {names.map((name) => (
                <li key={name}>
                    <span className="font-semibold text-ink">{name}</span> has no email — add it in the{" "}
                    <Link href={`${meetingHref}?edit=participants`} className="font-semibold">
                        meeting participants
                    </Link>
                </li>
            ))}
        </ul>
    );
}

// "3 tasks sent to Trello · 2 people notified by email" · "Trello not connected — connect it in Settings" …
function TrelloOutcome({ trello, emailText }: { trello: TrelloSendResult; emailText: string | null }) {
    const settingsLink = (
        <Link href="/settings?tab=integrations" className="font-semibold">
            Settings
        </Link>
    );
    const retryLink = (
        <Link href="/tasks" className="font-semibold">
            Tasks
        </Link>
    );
    switch (trello.status) {
        case "not_connected":
            return <p className="text-[15px] text-muted">Trello not connected — connect it in {settingsLink}.</p>;
        case "no_list":
            return <p className="text-[15px] text-muted">Trello is connected but no board is chosen — choose one in {settingsLink}.</p>;
        case "not_configured":
            return <p className="text-[15px] text-muted">Trello is not set up on this server: the tasks stay in MeetMind.</p>;
        case "board_failed":
            return (
                <p className="rounded-btn bg-danger-soft px-4 py-2.5 text-sm font-medium text-danger">
                    {trello.error ?? "The Trello board could not be prepared."} The tasks are saved: retry from {retryLink}.
                </p>
            );
        case "sent":
            if (trello.sentCount === 0 && trello.failedCount === 0) {
                return <p className="text-[15px] text-muted">{trello.error ?? "No task to send to Trello."}</p>;
            }
            return (
                <div className="flex flex-col items-center gap-2">
                    {trello.sentCount > 0 && (
                        <p className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-btn bg-status-done-bg px-4 py-2.5 text-sm font-medium text-status-done-text">
                            <span>
                                {plural(trello.sentCount, "task")} sent to {trello.boardName ? `“${trello.boardName}”` : "Trello"}
                                {emailText && ` · ${emailText}`}
                            </span>
                            {trello.boardUrl && (
                                <a href={trello.boardUrl} target="_blank" rel="noopener noreferrer" className="font-bold">
                                    Open board ↗
                                </a>
                            )}
                        </p>
                    )}
                    {trello.failedCount > 0 && (
                        <p className="text-sm font-semibold text-danger">
                            {trello.failedCount} failed — retry from {retryLink}
                        </p>
                    )}
                </div>
            );
    }
}

// Shown after the submit, instead of the proposals
function ReviewDone({ result, meetingHref }: { result: ReviewResult; meetingHref: string }) {
    const approved = result.tasks.filter((t) => t.status !== "rejected" && t.status !== "proposed").length;
    const rejected = result.tasks.filter((t) => t.status === "rejected").length;
    const emailText = emailSummary(result.notifications);
    // In the green Trello banner when there is one, else on its own
    const trelloBanner = result.trello.status === "sent" && result.trello.sentCount > 0;

    return (
        <section aria-labelledby="review-done-title" className="card flex flex-col items-center gap-3 px-5 py-12 text-center">
            <span aria-hidden="true" className="flex h-12 w-12 items-center justify-center rounded-full bg-status-done-bg text-status-done-text">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M5 12l5 5L20 7" />
                </svg>
            </span>
            <h1 id="review-done-title" className="text-[22px] font-bold text-ink">
                Review submitted
            </h1>
            <p className="text-[15px] text-muted">
                {plural(approved, "task")} approved · {rejected} rejected
            </p>
            <div role="status" className="flex flex-col items-center gap-2">
                <TrelloOutcome trello={result.trello} emailText={trelloBanner ? emailText : null} />
                {!trelloBanner && emailText && (
                    <p className="rounded-btn bg-status-done-bg px-4 py-2.5 text-sm font-medium text-status-done-text">{emailText}</p>
                )}
                <MissingEmails names={result.notifications?.missingEmail ?? []} meetingHref={meetingHref} />
            </div>
            <div className="mt-3 flex flex-wrap justify-center gap-3">
                <Link href={meetingHref} className="btn-primary">
                    View the meeting
                </Link>
                <Link href="/tasks" className="btn-outline">
                    Go to tasks
                </Link>
            </div>
        </section>
    );
}
