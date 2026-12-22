import Logo from "@/components/ui/Logo";

type StatusScreenProps = {
    // Small label above the title, e.g. "404"
    eyebrow?: string;
    title: string;
    text: string;
    // The buttons (links or buttons styled with .btn-primary / .btn-outline)
    children: React.ReactNode;
};

// Full-page message in MeetMind style, used by the 404 and error pages
export default function StatusScreen({ eyebrow, title, text, children }: StatusScreenProps) {
    return (
        <main className="flex min-h-screen flex-col items-center justify-center gap-8 bg-canvas px-4 py-10">
            <Logo href="/" />
            <div className="card flex w-full max-w-[480px] flex-col items-center gap-4 p-8 text-center">
                {eyebrow && <p className="font-mono text-sm font-medium text-accent">{eyebrow}</p>}
                <h1 className="text-[26px] leading-8 font-extrabold tracking-tight text-ink">{title}</h1>
                <p className="text-[15px] text-muted">{text}</p>
                <div className="mt-2 flex flex-wrap justify-center gap-3">{children}</div>
            </div>
        </main>
    );
}
