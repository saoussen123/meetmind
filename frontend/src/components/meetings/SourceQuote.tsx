// The sentence of the transcript a decision or a task comes from
export default function SourceQuote({ children }: { children: string }) {
    return <blockquote className="border-l-2 border-line-strong pl-3 text-sm text-muted italic">“{children}”</blockquote>;
}
