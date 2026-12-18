import { Link, useParams } from "react-router-dom";
import { useWorkspace } from "@cohivra/shared/react";
import { Minutes } from "@/components/MeetingDocuments";
import { Empty, PageTransition } from "@/components/ui";

export default function MeetingMinutes() {
  const { id = "" } = useParams<"id">();
  const { data } = useWorkspace();
  const meeting = data.meetings.find((item) => item.id === id);
  return (
    <PageTransition>
      {meeting ? <Minutes key={meeting.id} meeting={meeting} />
        : <Empty icon="meetings">This meeting was not found. <Link className="font-semibold text-accent underline" to="/meetings">Back to meetings</Link></Empty>}
    </PageTransition>
  );
}
