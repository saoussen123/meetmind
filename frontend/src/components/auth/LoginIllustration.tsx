export default function LoginIllustration() {
    return (
        <svg
            role="img"
            aria-label="Illustration : un enregistrement transformé en tâches"
            width="320"
            height="240"
            viewBox="0 0 320 240"
            fill="none"
            className="h-auto max-w-full"
        >
            {/* Nuages de fond */}
            <ellipse cx="160" cy="170" rx="140" ry="64" fill="var(--color-sky-soft)" />
            <circle cx="70" cy="110" r="30" fill="var(--color-sky-soft)" />
            <circle cx="250" cy="100" r="36" fill="var(--color-sky-soft)" />

            {/* Téléphone */}
            <rect x="118" y="44" width="92" height="160" rx="14" fill="var(--color-aubergine)" />
            <rect x="128" y="62" width="72" height="118" rx="6" fill="var(--color-surface)" />

            {/* Onde audio */}
            <path
                d="M140 90v14M148 84v26M156 92v10M164 80v34M172 88v18M180 94v6M188 86v22"
                stroke="var(--color-sky)"
                strokeWidth="4"
                strokeLinecap="round"
            />

            {/* Lignes de texte */}
            <rect x="138" y="128" width="52" height="6" rx="3" fill="var(--color-line-strong)" />
            <rect x="138" y="142" width="38" height="6" rx="3" fill="var(--color-line-strong)" />
            <rect x="138" y="156" width="46" height="6" rx="3" fill="var(--color-line-strong)" />

            {/* Carte de tâche validée */}
            <rect x="196" y="114" width="96" height="52" rx="6" fill="var(--color-surface)" stroke="var(--color-line)" strokeWidth="2" />
            <circle cx="214" cy="132" r="8" fill="var(--color-status-done-dot)" />
            <path d="M210 132l3 3 5-6" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
            <rect x="228" y="128" width="50" height="6" rx="3" fill="var(--color-line-strong)" />
            <rect x="208" y="148" width="70" height="6" rx="3" fill="var(--color-line)" />

            {/* Micro */}
            <circle cx="86" cy="62" r="20" fill="var(--color-sky)" />
            <rect x="80" y="52" width="12" height="18" rx="6" stroke="#FFFFFF" strokeWidth="2.4" />
            <path d="M76 64a10 10 0 0 0 20 0M86 74v4" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" />

            {/* Coche rouge */}
            <circle cx="250" cy="52" r="18" fill="var(--color-brand-red)" />
            <path d="M243 52l5 5 9-10" stroke="#FFFFFF" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />

            {/* Bouton + */}
            <circle cx="60" cy="160" r="16" fill="var(--color-surface)" stroke="var(--color-line)" strokeWidth="2" />
            <path d="M53 160h14M60 153v14" stroke="var(--color-sky)" strokeWidth="2.6" strokeLinecap="round" />
        </svg>
    );
}