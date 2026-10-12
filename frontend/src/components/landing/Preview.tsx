import { existsSync } from "fs";
import { join } from "path";
import Image from "next/image";
import SectionHeading from "@/components/landing/SectionHeading";

const PREVIEW_SRC = "/landing/dashboard-preview.png";
// Real size of public/landing/dashboard-preview.png (a 2x screenshot)
const PREVIEW_WIDTH = 2880;
const PREVIEW_HEIGHT = 2020;

export default function Preview() {
    // The screenshot is added by hand: show a neutral placeholder until it exists
    const hasScreenshot = existsSync(join(process.cwd(), "public", PREVIEW_SRC));

    return (
        <section id="preview" aria-labelledby="preview-title" className="scroll-mt-[72px] bg-canvas">
            <div className="mx-auto max-w-[1200px] px-4 pt-20 sm:px-6 sm:pt-24">
                <SectionHeading
                    id="preview-title"
                    eyebrow="Preview"
                    title="Everything in one dashboard"
                    subtitle="Meetings to review, upcoming deadlines and what was sent to Trello."
                />

                {/* Framed screenshot, cropped at the bottom and faded into the section */}
                <div className="relative mx-auto mt-12 h-[240px] max-w-[1100px] overflow-hidden rounded-t-card border border-b-0 border-line bg-surface shadow-xl sm:h-[420px] lg:h-[540px]">
                    {hasScreenshot ? (
                        <Image
                            src={PREVIEW_SRC}
                            alt="MeetMind dashboard preview"
                            width={PREVIEW_WIDTH}
                            height={PREVIEW_HEIGHT}
                            sizes="(min-width: 1148px) 1100px, 100vw"
                            className="h-auto w-full"
                        />
                    ) : (
                        <div
                            role="img"
                            aria-label="Dashboard preview"
                            className="flex aspect-[2880/2020] w-full items-start justify-center bg-surface pt-24 text-[15px] font-semibold text-muted"
                        >
                            Dashboard preview
                        </div>
                    )}
                    <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-24 bg-linear-to-b from-transparent to-canvas" />
                </div>
            </div>
        </section>
    );
}
