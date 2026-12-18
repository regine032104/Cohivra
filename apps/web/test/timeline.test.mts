import assert from "node:assert/strict";
import test from "node:test";
import { dayNumber, dayString, monday, pack, schedule, shiftDates } from "../src/lib/timeline";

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
