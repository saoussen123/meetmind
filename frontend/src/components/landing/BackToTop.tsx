"use client";

// The Next router handles "#…" links itself and only scrolls to an existing id,
// so "#top" alone does nothing: scroll the window instead (href kept for no-JS)
export default function BackToTop() {
    return (
        <a
            href="#top"
            onClick={(event) => {
                event.preventDefault();
                window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            className="text-muted no-underline hover:text-ink"
        >
            Back to top ↑
        </a>
    );
}
