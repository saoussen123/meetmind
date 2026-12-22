import type { Metadata } from "next";
import AuthCallbackPage from "./AuthCallbackPage";

export const metadata: Metadata = { title: "Signing in" };

export default function Page() {
    return <AuthCallbackPage />;
}
