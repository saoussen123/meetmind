import type { DashboardSummary, Task, TrelloBoard, TrelloCard } from "@/types";

// Mock data until the backend exposes the tasks / Trello endpoints.
// Tasks and Trello cards come from the done meetings in mock-meetings.ts ("4" Design review — Login, "2" Weekly stand-up).

export const mockTasks: Task[] = [
    { id: "t-1", title: "Write API docs for /auth", assignee: "Feriel A.", dueDate: "2026-10-10", status: "doing", meetingId: "4", syncedToTrello: true },
    { id: "t-2", title: "Stream live audio to AI service", assignee: "Saoussen M.", dueDate: "2026-10-13", status: "todo", meetingId: "4", syncedToTrello: true },
    { id: "t-3", title: "Prepare demo dataset", assignee: "Feriel A.", dueDate: "2026-10-15", status: "todo", meetingId: "2", syncedToTrello: true },
    { id: "t-4", title: "Fix login error messages", assignee: "Saoussen M.", dueDate: "2026-10-08", status: "done", meetingId: "4", syncedToTrello: true },
    { id: "t-5", title: "Set up the CI pipeline", assignee: "Feriel A.", dueDate: "2026-10-09", status: "done", meetingId: "2", syncedToTrello: true },
];

export const mockTrelloBoard: TrelloBoard = {
    name: "meetmind",
    url: "https://trello.com/b/meetmind",
    connected: true,
};

export const mockTrelloCards: TrelloCard[] = [
    { id: "c-1", title: "Write API docs for /auth", list: "Doing", meetingId: "4", createdAt: "2026-10-09T15:12", url: "https://trello.com/c/mm-auth-docs" },
    { id: "c-2", title: "Stream live audio to AI service", list: "To Do", meetingId: "4", createdAt: "2026-10-09T15:11", url: "https://trello.com/c/mm-live-audio-ai" },
    { id: "c-3", title: "Fix login error messages", list: "Done", meetingId: "4", createdAt: "2026-10-09T15:10", url: "https://trello.com/c/mm-login-errors" },
    { id: "c-4", title: "Review register page copy", list: "Done", meetingId: "4", createdAt: "2026-10-09T15:09", url: "https://trello.com/c/mm-register-copy" },
    { id: "c-5", title: "Prepare demo dataset", list: "To Do", meetingId: "2", createdAt: "2026-10-07T09:42", url: "https://trello.com/c/mm-demo-dataset" },
    { id: "c-6", title: "Set up the CI pipeline", list: "Done", meetingId: "2", createdAt: "2026-10-07T09:41", url: "https://trello.com/c/mm-ci" },
    { id: "c-7", title: "Update sprint board columns", list: "Done", meetingId: "2", createdAt: "2026-10-07T09:40", url: "https://trello.com/c/mm-board-columns" },
    { id: "c-8", title: "Write stand-up notes template", list: "Done", meetingId: "2", createdAt: "2026-10-07T09:39", url: "https://trello.com/c/mm-notes-template" },
    { id: "c-9", title: "Book the demo room", list: "Done", meetingId: "2", createdAt: "2026-10-07T09:38", url: "https://trello.com/c/mm-demo-room" },
    { id: "c-10", title: "Share the Figma link", list: "Done", meetingId: "2", createdAt: "2026-10-07T09:37", url: "https://trello.com/c/mm-figma" },
];

export const mockDashboardSummary: DashboardSummary = {
    meetingsThisMonth: 12,
    meetingsLastMonth: 8,
    tasksInProgress: 18,
};
