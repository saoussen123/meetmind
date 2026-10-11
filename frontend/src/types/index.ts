// Shapes returned by the backend (backend/src/modules/auth/auth.service.ts)

export type User = {
    id: string;
    email: string;
    firstName: string | null;
    lastName: string | null;
};

export type AuthResponse = {
    accessToken: string;
    user: User;
};

// Dashboard shapes (mock data in lib/mock-dashboard.ts until the meetings/tasks backend exists)

export type TaskStatus = "todo" | "doing" | "done";

// A task validated by the user (extracted from a meeting)
export type Task = {
    id: string;
    title: string;
    assignee: string;
    dueDate: string; // YYYY-MM-DD
    status: TaskStatus;
    meetingId: string;
    syncedToTrello: boolean;
};

export type TrelloList = "To Do" | "Doing" | "Done";

// A card created on the Trello board when validated tasks are sent
export type TrelloCard = {
    id: string;
    title: string;
    list: TrelloList;
    meetingId: string;
    createdAt: string; // local date-time
    url: string;
};

export type TrelloBoard = {
    name: string;
    url: string;
    connected: boolean;
};

// Aggregates the UI does not list item by item (future GET /dashboard/summary)
export type DashboardSummary = {
    meetingsThisMonth: number;
    meetingsLastMonth: number;
    tasksInProgress: number;
};
