"use client";

import { useEffect, useRef } from "react";
import { formatDuration } from "@/lib/meetings";

export type TranscriptLine = {
    key: string;
    speaker: string | null;
    text: string;
    startTime: number; // seconds
};

type LiveTranscriptProps = {
    // Final segments, in speaking order
    lines: TranscriptLine[];
    // The words being recognised right now (live only)
    partial?: { speaker: string | null; text: string } | null;
    emptyText: string;
};

// "S1" → "Speaker 1"; Speechmatics uses "UU" when it cannot tell
function speakerLabel(speaker: string | null): string {
    const match = speaker?.match(/^S(\d+)$/);
    return match ? `Speaker ${match[1]}` : "Speaker";
}

// Consecutive segments of the same speaker read as one paragraph
function paragraphs(lines: TranscriptLine[]) {
    const result: { key: string; speaker: string | null; startTime: number; text: string }[] = [];
    for (const line of lines) {
        const last = result[result.length - 1];
        if (last && last.speaker === line.speaker) {
            last.text += " " + line.text;
        } else {
            result.push({ key: line.key, speaker: line.speaker, startTime: line.startTime, text: line.text });
        }
    }
    return result;
}

export default function LiveTranscript({ lines, partial = null, emptyText }: LiveTranscriptProps) {
    const scrollRef = useRef<HTMLDivElement>(null);
    // Follows new text only while the reader is at the bottom
    const atBottom = useRef(true);
    const blocks = paragraphs(lines);

    useEffect(() => {
        const element = scrollRef.current;
        if (element && atBottom.current) element.scrollTop = element.scrollHeight;
    }, [lines.length, partial?.text]);

    return (
        <div
            ref={scrollRef}
            onScroll={(e) => {
                const el = e.currentTarget;
                atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
            }}
            aria-live="polite"
            className="max-h-[420px] min-h-[120px] overflow-y-auto rounded-card border border-line bg-subtle px-5 py-4"
        >
            {blocks.length === 0 && !partial ? (
                <p className="py-6 text-center text-[15px] text-muted">{emptyText}</p>
            ) : (
                <div className="flex flex-col gap-4">
                    {blocks.map((block) => (
                        <div key={block.key} className="flex flex-col gap-1">
                            <span className="flex items-center gap-2 text-[13px] font-bold text-ink">
                                {speakerLabel(block.speaker)}
                                <span className="font-mono text-xs font-normal text-muted">{formatDuration(Math.floor(block.startTime))}</span>
                            </span>
                            <p className="text-[15px] leading-relaxed text-ink">{block.text}</p>
                        </div>
                    ))}
                    {partial && (
                        <div className="flex flex-col gap-1">
                            <span className="text-[13px] font-bold text-muted">{speakerLabel(partial.speaker)}</span>
                            <p className="text-[15px] leading-relaxed text-muted italic">{partial.text}</p>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
