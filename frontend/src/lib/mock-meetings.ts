import type { MeetingStatus } from "@/components/ui/StatusBadge";

// Mock data until the backend exposes GET /meetings
export type Meeting = {
    id: string;
    code: string;
    title: string;
    date: string;
    duration: string;
    status: MeetingStatus;
    tasksLabel: string | null;
    action: "review" | "open";
};

export const mockMeetings: Meeting[] = [
    {
        id: "5",
        code: "MTG-0005",
        title: "Sprint planning – week 42",
        date: "08/10/2026",
        duration: "32:14",
        status: "to_review",
        tasksLabel: "6 proposed",
        action: "review",
    },
    {
        id: "4",
        code: "MTG-0004",
        title: "Backend progress meeting",
        date: "07/10/2026",
        duration: "18:40",
        status: "processing",
        tasksLabel: null,
        action: "open",
    },
    {
        id: "3",
        code: "MTG-0003",
        title: "Frontend design review",
        date: "05/10/2026",
        duration: "41:02",
        status: "done",
        tasksLabel: "4 sent",
        action: "open",
    },
    {
        id: "2",
        code: "MTG-0002",
        title: "Meeting with the supervisor",
        date: "02/10/2026",
        duration: "25:30",
        status: "done",
        tasksLabel: "3 sent",
        action: "open",
    },
    {
        id: "1",
        code: "MTG-0001",
        title: "MeetMind kick-off",
        date: "28/09/2026",
        duration: "55:08",
        status: "uploaded",
        tasksLabel: null,
        action: "open",
    },
];
