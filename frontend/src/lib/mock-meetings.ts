import type { MeetingStatus } from "@/components/ui/StatusBadge";

// Mock data until the backend exposes GET /meetings
export type Meeting = {
    id: string;
    code: string;
    title: string;
    startedAt: string; // local date-time, e.g. "2026-10-11T10:30"
    duration: string | null; // null until the recording is processed
    status: MeetingStatus;
    tasksLabel: string | null;
    taskCount: number | null;
    decisionCount: number | null;
    action: "review" | "open";
};

// Newest first
export const mockMeetings: Meeting[] = [
    {
        id: "6",
        code: "MTG-0006",
        title: "Sprint planning — Week 42",
        startedAt: "2026-10-11T10:30",
        duration: "48:12",
        status: "to_review",
        tasksLabel: "5 proposed",
        taskCount: 5,
        decisionCount: 2,
        action: "review",
    },
    {
        id: "5",
        code: "MTG-0005",
        title: "Client sync — TEK-UP portal",
        startedAt: "2026-10-10T15:00",
        duration: "31:40",
        status: "to_review",
        tasksLabel: "2 proposed",
        taskCount: 2,
        decisionCount: 1,
        action: "review",
    },
    {
        id: "4",
        code: "MTG-0004",
        title: "Design review — Login",
        startedAt: "2026-10-09T14:00",
        duration: "22:05",
        status: "done",
        tasksLabel: "4 sent",
        taskCount: 4,
        decisionCount: 1,
        action: "open",
    },
    {
        id: "3",
        code: "MTG-0003",
        title: "Backend kickoff",
        startedAt: "2026-10-08T09:30",
        duration: "55:30",
        status: "processing",
        tasksLabel: null,
        taskCount: null,
        decisionCount: null,
        action: "open",
    },
    {
        id: "2",
        code: "MTG-0002",
        title: "Weekly stand-up",
        startedAt: "2026-10-07T09:00",
        duration: "14:48",
        status: "done",
        tasksLabel: "6 sent",
        taskCount: 6,
        decisionCount: 0,
        action: "open",
    },
    {
        id: "1",
        code: "MTG-0001",
        title: "Retro — Sprint 41",
        startedAt: "2026-10-06T16:00",
        duration: null,
        status: "uploaded",
        tasksLabel: null,
        taskCount: null,
        decisionCount: null,
        action: "open",
    },
];

export const meetingsToReview = mockMeetings.filter((m) => m.status === "to_review");
