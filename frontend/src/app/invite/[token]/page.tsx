import type { Metadata } from "next";
import InvitePage from "./InvitePage";

export const metadata: Metadata = { title: "Invitation" };

export default function Page() {
    return <InvitePage />;
}
