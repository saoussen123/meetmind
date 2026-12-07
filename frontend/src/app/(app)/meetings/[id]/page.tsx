"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import StatusBadge from "@/components/ui/StatusBadge";
import { ApiError, getMeeting } from "@/lib/api";
import { clearSession } from "@/lib/auth";
import { formatRelativeDateTime } from "@/lib/dates";
import type { ApiMeeting } from "@/types";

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
                <p className="text-[15px] font-medium text-status-error-text">{state.message}</p>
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

    return (
        <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-3">
                <h1 className="page-title">{meeting.title}</h1>
                <StatusBadge status={meeting.status} />
            </div>
            <p className="page-subtitle">Created {formatRelativeDateTime(meeting.createdAt)}</p>
        </div>
    );
}

export default function MeetingDetailsPage() {
    return (
        <div className="flex flex-col gap-6">
            {backLink}
            {/* useParams needs a Suspense boundary with cacheComponents (the id is only known at request time) */}
            <Suspense fallback={null}>
                <MeetingDetails />
            </Suspense>
        </div>
    );
}
