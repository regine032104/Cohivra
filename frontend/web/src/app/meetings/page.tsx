import { useSearchParams } from "react-router-dom";
import { useState } from "react";
import { useWorkspace } from "@cohivra/shared/react";
import { usePhone } from "@/lib/usePhone";
import { ANY_DATE, CalendarFilter } from "@/components/CalendarFilter";
import { ProjectDocuments, ProjectFolders } from "@/components/DocumentsPanel";
import { NewMeeting } from "@/components/CreationForms";
import { MeetingsPanel } from "@/components/MeetingsPanel";
import { TeamHubHeader } from "@/components/TeamHubHeader";
import { PageTransition } from "@/components/ui";

export default function MeetingsAndDocuments() {
  const { data } = useWorkspace();
  const phone = usePhone();
  const [creating, setCreating] = useState(false);
  const [asked, setSearchParams] = useSearchParams();
  const [meetingDates, setMeetingDates] = useState(ANY_DATE);
  function changeProject(id: string) {
    const params = new URLSearchParams(asked);
    if (id) params.set("project", id);
    else params.delete("project");
    setSearchParams(params, { replace: true });
  }
  const view = asked.get("view");
  const selected = data.projects.find((item) => item.id === asked.get("project"));
  if (view === "documents") return (
    <PageTransition>
      {selected ? <ProjectDocuments key={selected.id} project={selected} requestedFolder={asked.get("folder")} /> : <ProjectFolders />}
    </PageTransition>
  );

  const project = selected?.id ?? "";
  const current = view === "minutes" || (!phone && view === "attended") ? view : "all";
  return (
    <PageTransition>
      <MeetingsPanel creating={creating} onProjectChange={changeProject} view={current} project={project} dates={phone ? ANY_DATE : meetingDates} onDatesChange={setMeetingDates}
        header={<TeamHubHeader tab={current === "minutes" ? "minutes" : "meetings"} project={project} onMeeting={() => setCreating(true)}
          calendar={!phone && <CalendarFilter value={meetingDates} onChange={setMeetingDates} dateLabel="Meeting start date" dates={data.meetings.map((meeting) => meeting.starts_at)} />} />} />
      {creating && <NewMeeting projectId={project} onClose={() => setCreating(false)} />}
    </PageTransition>
  );
}
