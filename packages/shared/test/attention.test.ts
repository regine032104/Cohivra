import assert from "node:assert/strict";
import { test } from "node:test";
import { attention, emptyWorkspace, seed, type Task } from '../src/index';

const now = new Date(2026, 11, 18, 12);
test("a first visit contains no fabricated work", () => {
  const view = attention(emptyWorkspace(now), now);
  assert.equal(view.shown.size, 0);
  assert.deepEqual(view.meetings, []);
});

test("local date boundaries, distinct ticket rows, explicit priority and identical titles", () => {
  const data = seed(now);
  const task = (id: string, date: string | null, more: Partial<Task> = {}): Task =>
    ({ ...data.tasks[0], id, title: "Same title", status: "todo", priority: "medium", due_date: date, ...more });
  data.tasks = [task("later","2026-12-19"), task("today","2026-12-18"), task("late","2026-12-17"),
    task("undated",null), task("closed","2026-12-17",{ status:"done" }),
    task("ticket","2026-12-16",{ type:"bug" }), task("flagged",null,{type:"bug",priority:"urgent"})];
  const view = attention(data,now);
  assert.deepEqual(view.late.map(t=>t.id), ["late"]);
  assert.equal(view.late[0].priority, "medium");
  assert.deepEqual(view.next.map(t=>t.id), ["today","later"]);
  assert.deepEqual(view.issues.map(t=>t.id), ["ticket","flagged"]);
  assert.equal(view.shown.size,5);
  assert.deepEqual(view.timeline.flatMap(item => 'task' in item ? [item.task.id] : []),
    ['ticket', 'late', 'today', 'later', 'flagged']);
  assert.equal(data.tasks[0].id, "later");
});

test("only active scheduled meetings are surfaced, in time order", () => {
  const data = seed(now);
  const example = data.meetings[0];
  const scheduled = { ...example, project_id:null, status:"scheduled" as const, duration_minutes:30 };
  data.meetings = [60, -60, -1, 5].map(offset => ({...scheduled,id:String(offset),starts_at:new Date(+now+offset*60000).toISOString()}));
  data.meetings.push({...data.meetings[0], id:"cancelled",status:"cancelled"});
  const archived = data.projects[0].id;
  data.projects[0].archived_at = now.toISOString();
  data.tasks = [{...data.tasks[0], project_id:archived,status:"done"}];
  data.meetings.push({...data.meetings[0],id:"archived",project_id:archived});
  assert.deepEqual(attention(data,now).meetings.map(m=>m.id),["-1","5","60"]);
  data.projects[0].archived_at = null;
  assert.ok(attention(data,now).meetings.some(m => m.id === "archived"));
});
