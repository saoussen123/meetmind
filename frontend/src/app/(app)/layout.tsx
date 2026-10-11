import AppHeader from "@/components/layout/AppHeader";
import Sidebar from "@/components/layout/Sidebar";

export default function AppLayout({
    children,
}: Readonly<{
    children: React.ReactNode;
}>) {
    return (
        <div className="flex min-h-screen flex-col bg-canvas">
            <AppHeader />

            <div className="flex flex-1 flex-wrap md:flex-nowrap">
                <Sidebar />
                <main className="min-w-0 flex-1 px-4 py-6 sm:px-10 sm:py-9">{children}</main>
            </div>
        </div>
    );
}
