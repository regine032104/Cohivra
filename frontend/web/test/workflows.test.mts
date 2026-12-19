import assert from "node:assert/strict";
import test from "node:test";
import {actionItems, actionRows, bodyText, checklist, para, plainText, syncActions, type Meeting, type Snapshot} from "@cohivra/shared";
import {minutesBody, minutesExport} from "../src/lib/meetingMinutes";
import {timelineReport, timelinePdf} from "../src/lib/timelinePdf";
import { activeProjects, activeProjectWork, archivedProjects, canArchive } from "../src/lib/projectArchive";
import { workspaceDefaults } from "../src/lib/workspaceDefaults";
import { byTaskOrder } from "../src/lib/priority";

test("open tasks sort by priority, then completed tasks by latest finish, including legacy records", () => {
  const day = (d: number) => `2026-12-0${d}T12:00:00Z`;
  const base = { status: "done", priority: "urgent", created_at: day(1) } as const;
  const rows = [
    { ...base, id: "earlier", completed_at: day(4) },
    { ...base, id: "latest", priority: "low", submitted_at: day(2), completed_at: day(5) },
    { ...base, id: "imported", completed_at: null },
    { ...base, id: "reviewed", submitted_at: day(3) },
    { ...base, id: "normal", status: "todo", priority: "medium" },
    { ...base, id: "urgent", status: "todo" },
  ] as const;
  assert.deepEqual([...rows].sort(byTaskOrder).map(t => t.id), ["urgent", "normal", "latest", "earlier", "reviewed", "imported"]);
});

const data = {
  members:[{user_id:"a",full_name:"Alex Lee"},{user_id:"b",full_name:"Bea Ray"}],
  tasks:[
    {title:"Review",project_id:"1", status:"todo", due_date:"2026-12-10", meeting_id:"m", assignee_id:"a"},
    {title:"Unplanned",project_id:"1", status:"backlog"},
    {title:"Elsewhere",project_id:"2",status:"done"},
  ],
  projects:[{id:"1",name:"Project A"}]
} as unknown as Snapshot;

test("phone summaries and search exclude missing, archived and unlinked work", () => {
  const source = {
    ...data,
    projects: [...data.projects, { id: "2", archived_at: "2026-12-19T00:00:00Z" }],
    meetings: ["1", "2", "missing", null].map(project_id => ({ project_id })),
    pages: [{ kind: "mom", project_id: "1" }, { kind: "doc", project_id: "1" }, { kind: "mom", project_id: "2" }],
  } as unknown as Snapshot;
  const work = activeProjectWork(source);
  assert.deepEqual(work.meetings, [source.meetings[0]]);
  assert.deepEqual(work.pages, [source.pages[0]]);
  assert.deepEqual(work.tasks, data.tasks.slice(0, 2));
  assert.equal(source.meetings.length, 4);
});

test("website projects stay active at 100% and restore without changing task status", () => {
  const complete = { ...data, projects: [{ ...data.projects[0], id: "2" }] };
  assert.deepEqual([...archivedProjects(complete)], []);
  const archived = { ...complete, projects: [{ ...complete.projects[0], archived_at: "2026-12-19T00:00:00Z" }] };
  assert.deepEqual([...archivedProjects(archived)], ["2"]);
  assert.equal(activeProjects(archived).length, 0);
  assert.equal(activeProjects(archived, "2").length, 1);
  const restored = { projects: [{ ...archived.projects[0], archived_at: null }] };
  assert.equal(activeProjects(restored).length, 1);
  assert.equal(complete.tasks.find(t => t.project_id === "2")?.status, "done");
  for (const role of ["admin", "member", "viewer", "owner"] as const) {
    assert.equal(canArchive({ userId: "a", members: [{ ...data.members[0], role }] }), role === "owner");
  }
});

test("workspace defaults are validated before populating new items", () => {
  const prefs = workspaceDefaults({ id: "w", name: "Test", created_at: "", web_settings: {
    duration: -1, taskPriority: "unknown", ticketPriority: "high", taskStatus: "done", layout: "list",
  } });
  assert.equal(prefs.duration, 30);
  assert.equal(prefs.taskPriority, "medium");
  assert.equal(prefs.ticketPriority, "high");
  assert.equal(prefs.taskStatus, "todo");
  assert.equal(prefs.layout, "list");
});

test("a project timeline contains only its tasks, including unscheduled work, and produces a PDF", async () => {
  const args = [data,data.projects[0],"2026-12-18"] as const;
  const report = JSON.stringify(timelineReport(...args));
  assert.match(report,/Review/);
  assert.match(report,/Unscheduled/);
  assert.match(report,/Alex Lee/);
  assert.doesNotMatch(report,/Elsewhere/);
  const pdf = await timelinePdf(...args);
  assert.equal(await pdf.slice(0,5).text(),"%PDF-");
});

test("minutes separate agenda, decisions, next meeting and assigned actions without duplicating tasks", () => {
  const meeting = {id:"m",title:"Sync",starts_at:"2026-12-18T02:00:00Z",duration_minutes:30,
    attendee_ids:["a","b"], absent_ids:["b"], agenda:"",minutes:"",decisions:""} as Meeting;
  const body = minutesBody(data,meeting);
  const blocks = body.doc.content!;
  assert.deepEqual(blocks.filter(b=>b.type==="heading").map(b=>plainText(b).trim()),[
    "Minutes: Sync","Meeting details","Agenda","Discussion points","Decisions made","Action items","Next meeting",
  ]);
  assert.equal(plainText(blocks.find(b=>plainText(b).startsWith("Attendees:"))!).trim(), "Attendees: Alex Lee");
  blocks.splice(blocks.length-2,0,checklist([{text:"Test login @Alex Lee due 2026-12-20"}]));
  blocks.push(para("Monday"));
  const actions = actionItems(body.doc,data.members);
  assert.deepEqual(syncActions(actions,data.tasks).create,[{title:"Test login",assignee:"a",due:"2026-12-20",done:false}]);
  const exported = minutesExport(body,actionRows(data,"m"));
  assert.match(bodyText(exported),/Responsible person/);
  assert.doesNotMatch(bodyText(body),/Responsible person/);
});
