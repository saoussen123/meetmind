import CardHeader from "@/components/dashboard/CardHeader";
import MeetingsTable from "@/components/meetings/MeetingsTable";
import type { Meeting } from "@/lib/mock-meetings";

export default function RecentMeetings({ meetings }: { meetings: Meeting[] }) {
    return (
        <section aria-labelledby="recent-meetings-title" className="card overflow-hidden">
            <CardHeader id="recent-meetings-title" title="Recent meetings" linkLabel="See all →" linkHref="/meetings" />
            <MeetingsTable meetings={meetings} variant="compact" />
        </section>
    );
}
