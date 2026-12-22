"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useWorkspace } from "@/components/layout/WorkspaceProvider";
import AccountSettings from "@/components/settings/AccountSettings";
import EmailSettings from "@/components/settings/EmailSettings";
import TrelloSettings from "@/components/settings/TrelloSettings";
import WorkspaceSettings from "@/components/settings/WorkspaceSettings";
import { clearSession } from "@/lib/auth";

type Message = { text: string; error: boolean };

type Tab = "workspace" | "integrations" | "account";

const TABS: { value: Tab; label: string }[] = [
    { value: "workspace", label: "Workspace" },
    { value: "integrations", label: "Integrations" },
    { value: "account", label: "Account" },
];

function parseTab(value: string | null): Tab {
    return TABS.find((t) => t.value === value)?.value ?? "workspace";
}

export default function SettingsPage() {
    return (
        <div className="flex flex-col gap-6">
            <div className="flex flex-col gap-1">
                <h1 className="page-title">Settings</h1>
                <p className="page-subtitle">Your workspace, its integrations and your account.</p>
            </div>
            {/* useSearchParams (?tab=) needs a Suspense boundary */}
            <Suspense fallback={<p role="status" className="text-[15px] text-muted">Loading…</p>}>
                <SettingsContent />
            </Suspense>
        </div>
    );
}

function SettingsContent() {
    const router = useRouter();
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const { isManager } = useWorkspace();
    const requested = parseTab(searchParams.get("tab"));
    // Integrations are for the project manager: the others land on Workspace
    const tab: Tab = requested === "integrations" && !isManager ? "workspace" : requested;
    const tabs = isManager ? TABS : TABS.filter((t) => t.value !== "integrations");
    const [message, setMessage] = useState<Message | null>(null);

    const selectTab = useCallback(
        (next: Tab) => {
            router.replace(next === "workspace" ? pathname : `${pathname}?tab=${next}`, { scroll: false });
        },
        [pathname, router],
    );

    // ?tab=integrations opened by a member / viewer: the URL follows the tab shown
    useEffect(() => {
        if (requested === "integrations" && !isManager) router.replace(pathname, { scroll: false });
    }, [requested, isManager, pathname, router]);

    // Back from /settings/trello/callback: ?trello=connected → success message, then a clean URL
    useEffect(() => {
        if (searchParams.get("trello") !== "connected") return;
        router.replace(`${pathname}?tab=integrations`, { scroll: false });
        // Deferred, and not cancelled on cleanup: in strict mode the second run may already see the clean URL
        setTimeout(() => setMessage({ text: "Trello connected. Now choose a board and a list.", error: false }), 0);
    }, [searchParams, pathname, router]);

    // The message disappears by itself
    useEffect(() => {
        if (!message) return;
        const timer = setTimeout(() => setMessage(null), 5000);
        return () => clearTimeout(timer);
    }, [message]);

    // Expired session: same behaviour as AuthGuard
    const handleUnauthorized = useCallback(() => {
        clearSession();
        router.replace("/login");
    }, [router]);

    // Arrow keys move between the tabs (WAI-ARIA tabs pattern)
    function onTabKeyDown(event: React.KeyboardEvent<HTMLButtonElement>, index: number) {
        if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
        event.preventDefault();
        const next = tabs[(index + (event.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length];
        selectTab(next.value);
        document.getElementById(`settings-tab-${next.value}`)?.focus();
    }

    return (
        <>
            <div role="tablist" aria-label="Settings" className="flex gap-6 border-b border-line">
                {tabs.map((t, index) => {
                    const active = t.value === tab;
                    return (
                        <button
                            key={t.value}
                            id={`settings-tab-${t.value}`}
                            type="button"
                            role="tab"
                            aria-selected={active}
                            aria-controls="settings-panel"
                            tabIndex={active ? 0 : -1}
                            onClick={() => selectTab(t.value)}
                            onKeyDown={(e) => onTabKeyDown(e, index)}
                            className={`-mb-px border-b-2 px-0.5 pb-3 text-[15px] ${
                                active ? "border-accent font-bold text-ink" : "border-transparent font-semibold text-muted hover:text-ink"
                            }`}
                        >
                            {t.label}
                        </button>
                    );
                })}
            </div>

            <p
                role="status"
                className={
                    message
                        ? `rounded-btn px-4 py-2.5 text-sm font-medium ${message.error ? "bg-danger-soft text-danger" : "bg-status-done-bg text-status-done-text"}`
                        : "sr-only"
                }
            >
                {message?.text}
            </p>

            <div id="settings-panel" role="tabpanel" aria-labelledby={`settings-tab-${tab}`} className="flex flex-col gap-6">
                {tab === "workspace" && <WorkspaceSettings onUnauthorized={handleUnauthorized} onMessage={setMessage} />}
                {tab === "integrations" && (
                    <>
                        <TrelloSettings onUnauthorized={handleUnauthorized} onMessage={setMessage} />
                        <EmailSettings onUnauthorized={handleUnauthorized} onMessage={setMessage} />
                    </>
                )}
                {tab === "account" && <AccountSettings onUnauthorized={handleUnauthorized} onMessage={setMessage} />}
            </div>
        </>
    );
}
