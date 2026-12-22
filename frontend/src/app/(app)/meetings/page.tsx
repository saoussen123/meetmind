import type { Metadata } from "next";
import MeetingsPage from "./MeetingsPage";

// Client-only page behind AuthGuard (the session lives in localStorage): it is not rendered on the server,
// so there is nothing for Next to validate for instant navigation.
export const instant = false;

export const metadata: Metadata = { title: "Meetings" };

export default function Page() {
    return <MeetingsPage />;
}
