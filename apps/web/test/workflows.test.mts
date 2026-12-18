import assert from "node:assert/strict";
import test from "node:test";
import {actionItems, actionRows, bodyText, checklist, para, plainText, syncActions, type Meeting, type Snapshot} from "@cohivra/shared";
import {minutesBody, minutesExport} from "../src/lib/meetingMinutes";
import {timelineReport, timelinePdf} from "../src/lib/timelinePdf";

const data = {
  members:[{user_id:"a",full_name:"Alex Lee"},{user_id:"b",full_name:"Bea Ray"}],
  tasks:[
    {title:"Review",project_id:"1", status:"todo", due_date:"2026-12-10", meeting_id:"m", assignee_id:"a"},
    {title:"Unplanned",project_id:"1", status:"backlog"},
    {title:"Elsewhere",project_id:"2",status:"done"},
  ],
  projects:[{id:"1",name:"Project A"}]
} as unknown as Snapshot;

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
