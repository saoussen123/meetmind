import type { Metadata } from "next";
import TrelloCallbackPage from "./TrelloCallbackPage";

// Client-only page behind AuthGuard (the session lives in localStorage): it is not rendered on the server,
// so there is nothing for Next to validate for instant navigation.
export const instant = false;

export const metadata: Metadata = { title: "Connecting Trello" };

export default function Page() {
    return <TrelloCallbackPage />;
}
