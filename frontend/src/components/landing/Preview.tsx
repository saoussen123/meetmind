import ProductPreview from "@/components/landing/ProductPreview";

// "Preview" section: the animated product preview (live transcript -> extracted tasks)
export default function Preview() {
    return (
        <section id="preview" aria-labelledby="preview-title" className="scroll-mt-[72px] bg-canvas">
            <div className="mx-auto flex max-w-[1200px] flex-col items-center gap-12 px-4 py-20 sm:px-6 sm:py-24">
                <div className="flex flex-col items-center gap-3 text-center">
                    <h2 id="preview-title" className="page-title">
                        From conversation to Trello in seconds
                    </h2>
                    <p className="page-subtitle">MeetMind listens, extracts tasks, and waits for your approval.</p>
                </div>

                <ProductPreview />
            </div>
        </section>
    );
}
