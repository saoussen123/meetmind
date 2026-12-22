import type { Metadata } from "next";
import CtaBanner from "@/components/landing/CtaBanner";
import Features from "@/components/landing/Features";
import Footer from "@/components/landing/Footer";
import Hero from "@/components/landing/Hero";
import HowItWorks from "@/components/landing/HowItWorks";
import Navbar from "@/components/landing/Navbar";
import Preview from "@/components/landing/Preview";

export const metadata: Metadata = {
    title: { absolute: "MeetMind — Record your meeting, get your Trello tasks" },
    description:
        "MeetMind transcribes your meeting live, extracts decisions and tasks, and sends them to Trello once you approve them.",
};

// Public landing page (outside the (app) group: no auth guard)
export default function HomePage() {
    return (
        <>
            <Navbar />
            <main>
                <Hero />
                <HowItWorks />
                <Features />
                <Preview />
                <CtaBanner />
            </main>
            <Footer />
        </>
    );
}
