"use client";

import { useEffect, useId, useRef } from "react";

type ModalProps = {
    open: boolean;
    onClose: () => void;
    title: string;
    children: React.ReactNode;
    // Buttons row at the bottom (Cancel / Save…)
    footer?: React.ReactNode;
    // false while a request runs: Escape and the backdrop do not close it
    dismissible?: boolean;
};

// Native <dialog> opened with showModal(): focus stays inside, Escape closes it,
// and the focus goes back to the button that opened it.
export default function Modal({ open, onClose, title, children, footer, dismissible = true }: ModalProps) {
    const dialogRef = useRef<HTMLDialogElement>(null);
    const titleId = useId();

    useEffect(() => {
        const dialog = dialogRef.current;
        if (!dialog) return;
        if (open && !dialog.open) dialog.showModal();
        if (!open && dialog.open) dialog.close();
    }, [open]);

    return (
        <dialog
            ref={dialogRef}
            aria-labelledby={titleId}
            // Escape: the parent decides (the dialog stays open while saving)
            onCancel={(e) => {
                e.preventDefault();
                if (dismissible) onClose();
            }}
            // A click on the backdrop targets the <dialog> itself
            onClick={(e) => {
                if (e.target === e.currentTarget && dismissible) onClose();
            }}
            className="card m-auto w-[calc(100%-2rem)] max-w-[560px] p-0 text-ink shadow-[0_8px_24px_rgba(0,0,0,0.08)] backdrop:bg-ink/40"
        >
            {open && (
                <div className="flex max-h-[85vh] flex-col">
                    <div className="flex items-center justify-between gap-4 border-b border-line px-6 py-4">
                        <h2 id={titleId} className="text-lg font-bold text-ink">
                            {title}
                        </h2>
                        <button
                            type="button"
                            onClick={onClose}
                            disabled={!dismissible}
                            aria-label="Close"
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-btn text-muted hover:bg-subtle hover:text-ink disabled:opacity-60"
                        >
                            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                                <path d="M18 6 6 18M6 6l12 12" />
                            </svg>
                        </button>
                    </div>
                    <div className="overflow-y-auto px-6 py-5">{children}</div>
                    {footer && <div className="flex flex-wrap items-center justify-end gap-3 border-t border-line px-6 py-4">{footer}</div>}
                </div>
            )}
        </dialog>
    );
}
