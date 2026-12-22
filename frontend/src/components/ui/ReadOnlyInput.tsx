type ReadOnlyInputProps = {
    id: string;
    value: string;
    // Id of the helper text under the field ("It can't be changed here.")
    describedBy?: string;
    // Extra classes for the input (e.g. font-mono for a link)
    className?: string;
    // Wrapper classes (width in a flex row)
    wrapperClassName?: string;
    onFocus?: (event: React.FocusEvent<HTMLInputElement>) => void;
};

// The one read-only field of the app: .input-readonly (grey, muted, no focus ring) and a lock icon
export default function ReadOnlyInput({ id, value, describedBy, className = "", wrapperClassName = "", onFocus }: ReadOnlyInputProps) {
    return (
        <div className={`relative ${wrapperClassName}`}>
            <input id={id} value={value} readOnly aria-readonly="true" aria-describedby={describedBy} onFocus={onFocus} className={`input-readonly ${className}`} />
            <svg
                aria-hidden="true"
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-muted"
            >
                <rect x="4" y="11" width="16" height="10" rx="2" />
                <path d="M8 11V7a4 4 0 0 1 8 0v4" />
            </svg>
        </div>
    );
}
