import Link from "next/link";

export default function CtaBanner() {
    return (
        <section aria-labelledby="cta-title" className="bg-canvas">
            <div className="mx-auto flex max-w-[1200px] flex-col items-center gap-4 px-4 py-20 text-center sm:px-6 sm:py-24">
                <h2 id="cta-title" className="text-[28px] leading-tight font-extrabold tracking-tight text-ink sm:text-[36px]">
                    Ready for your next meeting?
                </h2>
                <p className="text-base text-muted sm:text-[17px]">Create your account and record your first meeting in a minute.</p>
                <Link href="/register" className="btn-primary mt-4 h-12 px-6 text-white hover:text-white">
                    Get started — it&apos;s free
                </Link>
            </div>
        </section>
    );
}
