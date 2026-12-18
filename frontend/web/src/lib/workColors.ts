import type { TaskStatus } from "@cohivra/shared";

// Website-only pairs keep labels readable on either workspace background.
const neutral = { bg: "light-dark(#e8eef8,#21344e)", ink: "light-dark(#3e5370,#c3d3ed)" };
const blue = { bg: "light-dark(#deedff,#15365f)", ink: "light-dark(#0d509e,#83caff)" };
const cyan = { bg: "light-dark(#d6f4ff,#0d3951)", ink: "var(--success)" };
const rose = { bg: "var(--c-danger-soft)", ink: "var(--c-danger)" };
const slate = { bg: "var(--c-signal-soft)", ink: "var(--c-signal)" };

export const statusColors: Record<TaskStatus, typeof neutral> = {
  backlog: neutral, todo: neutral, in_progress: blue, in_review: slate, done: cyan,
};
export const projectColors = {
  "To Do": neutral, "In Progress": blue, "In Review": slate, Completed: cyan, "At Risk": rose,
};
