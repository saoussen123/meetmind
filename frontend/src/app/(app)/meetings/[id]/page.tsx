import type { Metadata } from "next";
import MeetingDetailsPage from "./MeetingDetailsPage";

// Client-only page behind AuthGuard (the session lives in localStorage): it is not rendered on the server,
// so there is nothing for Next to validate for instant navigation.
export const instant = false;

export const metadata: Metadata = { title: "Meeting" };

export default function Page() {
    return <MeetingDetailsPage />;
}
