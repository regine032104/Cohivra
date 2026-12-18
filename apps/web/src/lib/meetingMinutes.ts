import { actionRows, heading, momBody, para, plainText, table, type PageBody } from "@cohivra/shared";

// Keep agenda, notes, pictures and existing linked tasks in the shared format.
// Only use the new outline when starting or explicitly rebuilding minutes.
export function minutesBody(...[data, meeting, sources]: Parameters<typeof momBody>) {
  const present = meeting.attendee_ids.filter(id => !meeting.absent_ids?.includes(id));
  const body = momBody(data, {...meeting, attendee_ids:present}, sources);
  const blocks = body.doc.content!;
  const index = (title:string) => blocks.findIndex(b => b.type === "heading" && plainText(b).trim() === title);
  blocks.splice(1,0,heading(2,"Meeting details"));
  if (!present.length) blocks.splice(3,0,para("Attendees: "));
  if (index("Agenda") < 0) blocks.splice(index("Notes"),0,heading(2,"Agenda"),para());
  const notes = index("Notes");
  if (notes >= 0) blocks[notes] = heading(2,"Discussion points");
  const decisions = index("Decisions");
  if (decisions >= 0) blocks[decisions] = heading(2,"Decisions made");
  const end = blocks.findLastIndex(b=>b.type === "heading" && plainText(b).trim() === "Action items");
  if (end >= 0) blocks.splice(end+2,0,heading(2,"Next meeting"),para());
  return body;
}

// Owners and deadlines may have been assigned in Review after the minutes were written.
export function minutesExport(body:PageBody, rows:ReturnType<typeof actionRows>) {
  if (rows.length <= 1) return body;
  return {...body, doc:{...body.doc,content:[
    ...(body.doc.content ?? []), heading(2,"Linked tasks"),
    table(["Action item","Responsible person","Deadline","Status"],rows.slice(1)),
  ]}};
}
