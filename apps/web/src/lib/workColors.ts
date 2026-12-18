import type { Priority, TaskStatus } from "@cohivra/shared";

// Website-only pairs keep labels readable on either workspace background.
const neutral = { bg: "#dddce3", ink: "#44435b" };
const blue = { bg: "#d6deef", ink: "#294986" };
const mint = { bg: "#d0e6de", ink: "#16604b" };
const rose = { bg: "#eccfce", ink: "#88232b" };
const sand = { bg: "#efe1c7", ink: "#795008" };

export const statusColors: Record<TaskStatus, typeof neutral> = {
  backlog: { bg: "#e2dfdc", ink: "#524c47" }, todo: neutral, in_progress: blue, in_review: sand, done: mint,
};
export const priorityColors: Record<Priority, typeof neutral> = {
  low: mint, medium: sand, high: rose, urgent: { bg: "#f2bdbd", ink: "#791c23" },
};
export const projectColors = {
  "To Do": neutral, "In Progress": blue, "In Review": sand, Completed: mint, "At Risk": rose,
};
