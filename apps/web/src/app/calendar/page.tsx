"use client";
import Link from "next/link";
import { useState } from "react";
import { useCalendarFocus } from "@/lib/useCalendarFocus";
import { localDate } from "@cohivra/shared";
import { groupByDay, icons } from "@/lib/calendarEvents";
import { useWorkspace } from "@cohivra/shared/react";
import { NewMeeting } from "@/components/CreationForms";
import { Icon } from "@/components/icons";
import { Filter, PageHeader, PageTools, PageTransition } from "@/components/ui";
import { CALENDAR_WEEK, calendarDays } from "@/lib/calendar";

const kinds = [{ id: "", label: "All events" }, ...Object.keys(icons).map(id => ({ id, label: id + "s" }))];

export default function Calendar() {
  const { data, canEdit } = useWorkspace();
  const today = localDate();
  const [day, setDay] = useState(today);
  const [kind, setKind] = useState("");
  const [adding, setAdding] = useState(false);
  const focusDay = useCalendarFocus(day, setDay);
  const month = new Date(day+"T12:00");
  const days = calendarDays(month).filter(date => date.getMonth() === month.getMonth());
  const monthName = month.toLocaleDateString(undefined,{month:"long",year:"numeric"});
  const move = (by:number) => setDay(localDate(new Date(month.getFullYear(), month.getMonth()+by, 1)));
  const events = groupByDay(data,today,kind);
  const agenda = days.filter(date => localDate(date) === day || (localDate(date) > day && events.has(localDate(date))));
  return <PageTransition>
    <PageTools><PageHeader title="Calendar" note="Select a day to see its schedule and what’s next this month.">
      {canEdit && <button className="btn-primary" onClick={() => setAdding(true)}><Icon name="plus" className="size-4" />New meeting</button>}
    </PageHeader></PageTools>
    <div className="schedule">
      <section className="date-picker" aria-label="Choose a date">
        <div className="flex items-center justify-between gap-1">
          <button aria-label="Previous month" onClick={() => move(-1)}><Icon name="back" /></button>
          <h2 aria-live="polite">{monthName}</h2>
          <button aria-label="Next month" onClick={() => move(1)}><Icon name="forward" /></button>
        </div>
        <div className="grid grid-cols-7 gap-y-0.5">
          {CALENDAR_WEEK.map(d => <div className="py-2 text-center text-xs text-muted" key={d.full}>{d.short}</div>)}
          {days.map((date,i) => {
            const key = localDate(date);
            const count = events.get(key)?.length ?? 0;
            return <button key={key} style={i === 0 ? {gridColumnStart: date.getDay()+1} : undefined}
              aria-label={date.toLocaleDateString(undefined,{dateStyle:"full"})+", "+count+(count === 1 ? " event" : " events")}
              {...focusDay(key)}
              aria-current={key === today ? "date" : undefined} aria-pressed={key === day} onClick={() => setDay(key)}>
              {date.getDate()}{count > 0 && <span aria-hidden="true" />}
            </button>;
          })}
        </div>
        <div className="mt-2 flex items-center justify-between border-t border-line pt-1">
          <button className="text-link" onClick={() => setDay(today)}>Today</button>
          <button className="text-link" onClick={() => setDay(localDate(days[0]))}>Full month</button>
        </div>
      </section>
      <section className="min-w-0" aria-label="Agenda">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h2>Agenda</h2>
          <Filter label="Event type" value={kind} onChange={setKind} options={kinds} />
        </div>
        <div className="agenda">
          {agenda.map(date => {
            const key = localDate(date);
            const rows = events.get(key) ?? [];
            return <section key={key}>
              <h3 className="px-3 py-2 text-sm font-semibold" aria-live={key === day ? "polite" : undefined}>
                <time dateTime={key}>{key === today && "Today · "}{date.toLocaleDateString(undefined,{weekday:"short",month:"long",day:"numeric"})}</time>
              </h3>
              {rows.map(item => <Link key={item.href} href={item.href}>
                <span className="flex items-center gap-1.5 text-xs text-muted"><Icon className="size-4" name={icons[item.type]} />{item.type}</span>
                <strong className="wrap-anywhere text-sm font-semibold">{item.title}</strong>
                <span className={item.late ? "text-danger" : "text-muted"}>{item.detail}</span>
              </Link>)}
              {!rows.length && <p role="status" className="px-3 py-4 text-sm text-muted">
                {kind ? "No "+kind.toLowerCase()+"s" : "Nothing scheduled"} {agenda.length === 1 ? "for the rest of this month." : "on this date."}
              </p>}
            </section>;
          })}
        </div>
      </section>
    </div>
    {adding && <NewMeeting projectId="" date={day} onClose={() => setAdding(false)} />}
  </PageTransition>;
}
