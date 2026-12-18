import assert from "node:assert/strict";
import test from "node:test";
import type { Snapshot } from "@cohivra/shared";
import { dayNumber, dayString, monday, pack, schedule, shiftDates, taskCategory, timelineEvents } from "../src/lib/timeline";
import { timelineReport } from "../src/lib/timelinePdf";

test("category uses the task origin before matching its subject", () => {
  const task = { type: "task", meeting_id: null, title: "Update the README" } as const;
  assert.equal(taskCategory(task), "Documents");
  assert.equal(taskCategory({ ...task, meeting_id: "mt" }), "Meetings");
  assert.equal(taskCategory({ ...task, meeting_id: "mt", type: "bug" }), "Tickets");
  assert.equal(taskCategory({ ...task, title: "Triage QA tickets" }), "Tickets");
  assert.equal(taskCategory({ ...task, title: "Prepare meeting agenda" }), "Meetings");
  assert.equal(taskCategory({ ...task, title: "System documentation" }), "Documents");
  assert.equal(taskCategory({ ...task, title: "[System] Fix document upload" }), "System");
  assert.equal(taskCategory({ ...task, title: "Documents: Write meeting guide" }), "Documents");
  assert.equal(taskCategory({ ...task, title: "Update system login" }), "System");
  assert.equal(taskCategory({ ...task, title: "Improve dashboard loading" }), "System");
});

test("category timeline includes project events once and respects document visibility and archives", () => {
  const stamp = new Date(2026, 11, 19, 0, 30).toISOString();
  const page = { project_id: "p", created_at: stamp, created_by: "me", kind: "doc", title: "Guide" };
  const file = { project_id: "p", created_at: stamp, uploaded_by: "me", name: "Launch.pdf" };
  const meeting = { project_id: "p", starts_at: stamp, title: "Planning" };
  const data = {
    userId: "me", projects: [{id:"p",name:"App"}, {id:"q",archived_at:stamp}], tasks: [],
    meetings: [{...meeting,id:"m"}, {...meeting,id:"cancel",status:"cancelled"}, {...meeting,id:"past",project_id:"q"}, {...meeting,id:"all",project_id:null}],
    pages: [{...page,id:"a"}, {...page,id:"b",created_by:"other"}, {...page,id:"c",task_id:"task"}, {...page,id:"d",kind:"mom"}],
    documents: [{...file,id:"f"}, {...file,id:"g",meeting_id:"m"}, {...file,id:"h",task_id:"bug"}],
  } as unknown as Snapshot;
  const events = timelineEvents(data,"cloud");
  assert.deepEqual(events.map(e => e.id), ["meeting-m","meeting-all","page-a","file-f"]);
  assert.ok(events.every(e => e.date === "2026-12-19"));
  assert.deepEqual(timelineEvents(data,"cloud","p").map(e => e.id), ["meeting-m","page-a","file-f"]);
  assert.deepEqual(timelineEvents(data,"cloud","q").map(e => e.id), ["meeting-past"]);
  const report = JSON.stringify(timelineReport(data,data.projects[0],"2026-12-19",events));
  assert.match(report,/Documents.*Guide/);
  assert.match(report,/Launch.pdf/);
  assert.equal(report.match(/Planning/g)?.length, 1);
});

test("start and due dates are inclusive and follow local calendar days", () => {
  const start = new Date(2026, 11, 30, 0, 30).toISOString();
  const span = schedule({ start_at: start, due_date: "2027-01-02" })!;
  assert.equal(dayString(span.first), "2026-12-30");
  assert.equal(dayString(monday(span.first)), "2026-12-28");
  assert.equal(span.last - span.first + 1, 4);
  assert.ok(span.range);
});

test("undated tasks are separate and a single date never implies a duration", () => {
  assert.equal(schedule({ due_date: null }), null);
  const date = "2026-12-18";
  const start_at = new Date(2026, 11, 18, 9).toISOString();
  const pin = { first: dayNumber(date), last: dayNumber(date), range: false };
  assert.deepEqual(schedule({ due_date: date }), pin);
  assert.deepEqual(schedule({ start_at, due_date: null }), pin);
  assert.deepEqual(schedule({ start_at: new Date(2026, 11, 19).toISOString(), due_date: date }), pin);
});

test("a move preserves the local start time and leaves missing dates unset", () => {
  const dates = { start_at: new Date(2024, 1, 28, 14, 30).toISOString(), due_date: "2024-02-29" };
  assert.deepEqual(shiftDates(dates, 1), {start_at: new Date(2024, 1, 29, 14, 30).toISOString(), due_date: "2024-03-01"});
  assert.deepEqual(shiftDates({ due_date: dates.due_date }, -1), {due_date: "2024-02-28"});
  assert.equal(dates.due_date, "2024-02-29");
});

test("overlapping titles wrap to another row and later tasks reuse space", () => {
  const {rows, placed} = pack([{left: 108, width: 30}, {left: 0, width: 100}, {left: 30, width: 120}]);
  assert.equal(rows, 2);
  assert.deepEqual(placed.map(item => item.row), [0, 1, 0]);
});
