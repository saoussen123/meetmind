import type { Metadata } from "next";
import RegisterPage from "./RegisterPage";

export const metadata: Metadata = { title: "Create account" };

export default function Page() {
    return <RegisterPage />;
}
