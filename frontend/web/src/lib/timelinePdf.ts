import { memberName, statusLabel, type Project, type Snapshot } from "@cohivra/shared";
import { dayNumber, dayString, schedule } from "./timeline";

export const timelineTones = {
  todo: "#674fc8", backlog: "#5d6374", in_progress: "#0676a4", in_review: "#f4c536", done: "#08786c",
};
export const lateTone = "#cc491a";

/** Each scheduled task occupies one row, with inclusive spans on a common axis. */
export function timelineReport(data: Snapshot, project: Project, today: string) {
  const tasks = data.tasks.filter(t => t.project_id === project.id);
  const rows = tasks.map(task => ({task, span:schedule(task)}))
    .sort((a,b) => (a.span?.first ?? Infinity) - (b.span?.first ?? Infinity));
  const dates = rows.flatMap(r => r.span ? [r.span.first, r.span.last] : []);
  if (project.due_date) dates.push(dayNumber(project.due_date));
  const first = dates.length ? Math.min(...dates) : dayNumber(today);
  const days = Math.max(first, ...dates) - first + 1;
  const interval = Math.max(1, Math.ceil(days / 10));
  const columns = Math.ceil(days / interval);
  const ticks = Array.from({length:columns},(_,i) => first + i * interval);
  const headers = ["Task", "Assigned to", "Status", "Dates", ...ticks.map(d => dayString(d).slice(days > 365 ? 2 : 5))];
  const body: unknown[][] = [headers.map(text => ({text,bold:true,color:"#ffffff",fillColor:"#28272b"}))];
  for (const {task,span} of rows) {
    const overdue = !!task.due_date && task.due_date < today && task.status !== "done";
    const datesText = !span ? "Unscheduled" : span.range ? dayString(span.first) + " – " + dayString(span.last)
      : (task.due_date ? "Due " : "Starts ") + dayString(span.first);
    const color = overdue ? lateTone : timelineTones[task.status];
    body.push([
      {text:task.title, bold:true}, memberName(data,task.assignee_id),
      {text:statusLabel(task.status) + (overdue ? " · Late" : ""), color:overdue ? "#a62f12" : "#30303a"},
      datesText,
      ...ticks.map(start => ({text:" ",fillColor:span && span.first < start+interval && span.last >= start ? color : "#f2f1f3"})),
    ]);
  }
  return {
    pageSize:"A4", pageOrientation:"landscape", pageMargins:[28,32,28,32],
    info:{title:project.name+" · Timeline"},
    defaultStyle:{fontSize:9,color:"#25232a"},
    content:[
      {text:project.name, fontSize:18, bold:true},
      {text:"Project timeline   /   "+today+"   /   "+tasks.length+" tasks"+(project.due_date ? "   /   Target "+project.due_date : ""),margin:[0,6,0,12]},
      {text:dates.length ? dayString(first)+" to "+dayString(first+days-1)+"   ·   Each column starts on the date shown and spans "+interval+(interval===1 ? " day." : " days.") : "No dates assigned.",margin:[0,0,0,9]},
      {table:{headerRows:1,widths:[150,78,70,85,...ticks.map(() => "*")],body},
        layout:{hLineWidth:()=>.6, vLineWidth:()=>.6,hLineColor:()=>"#dedbe0",vLineColor:()=>"#ffffff",paddingTop:()=>6,paddingBottom:()=>6}},
    ],
  };
}

export async function timelinePdf(data: Snapshot, project: Project, today: string) {
  const [{default:pdfMake},fonts] = await Promise.all([import("pdfmake/build/pdfmake"),import("pdfmake/build/vfs_fonts")]);
  pdfMake.addVirtualFileSystem(fonts.default ?? fonts);
  return pdfMake.createPdf(timelineReport(data,project,today)).getBlob();
}
