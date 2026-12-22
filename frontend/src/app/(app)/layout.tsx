import { Suspense } from "react";
import AppHeader from "@/components/layout/AppHeader";
import AuthGuard from "@/components/layout/AuthGuard";
import Sidebar from "@/components/layout/Sidebar";
import WorkspaceProvider, { WorkspaceScope } from "@/components/layout/WorkspaceProvider";

export default function AppLayout({
    children,
}: Readonly<{
    children: React.ReactNode;
}>) {
    return (
        <AuthGuard>
            {/* The pages render once the active workspace is known (it is sent as X-Workspace-Id) */}
            <WorkspaceProvider>
                <div className="flex min-h-screen flex-col bg-canvas">
                    <AppHeader />

                    <div className="flex flex-1 flex-wrap md:flex-nowrap">
                        {/* Sidebar reads the pathname: Next 16 needs a Suspense boundary for routes like /meetings/[id] */}
                        <Suspense fallback={<div aria-hidden="true" className="w-full border-b border-sidebar-border bg-sidebar md:w-24 md:border-r md:border-b-0" />}>
                            <Sidebar />
                        </Suspense>
                        <main className="min-w-0 flex-1 px-4 py-6 sm:px-10 sm:py-9">
                            {/* Remounted when the workspace changes: every page reloads its data */}
                            <WorkspaceScope>{children}</WorkspaceScope>
                        </main>
                    </div>
                </div>
            </WorkspaceProvider>
        </AuthGuard>
    );
}
