import Sidebar from "@/components/layout/Sidebar";
import Topbar from "@/components/layout/Topbar";

export default function AppLayout({ children }: Readonly<{ children: React.ReactNode }>) {
    return (
        <div className="flex h-screen flex-col">
            <Topbar />
            <div className="flex min-h-0 flex-1">
                <Sidebar />
                <main className="flex-1 overflow-y-auto bg-canvas">{children}</main>
            </div>
        </div>
    );
}
