
import { useEffect, useId, useRef, useState } from "react";
import { DUE_FILTERS, localDate, type DueFilter } from "@cohivra/shared";
import { CALENDAR_WEEK, calendarDays } from "@/lib/calendar";
import { Icon } from "./icons";
import { Field } from "./ui";

type DateOrder = "" | "earliest" | "latest";
type Period = "month" | "year" | "any-year" | "all";
export type CalendarSelection = { year: string; month: string; order: DateOrder };
export const ANY_DATE: CalendarSelection = { year: "", month: "", order: "" };
const MONTHS = Array.from({ length: 12 }, (_, i) => ({
  id: String(i + 1).padStart(2, "0"),
  label: new Date(2000, i, 1).toLocaleDateString(undefined, { month: "long" }),
}));

export const hasPeriod = ({ year, month }: CalendarSelection) => !!(year || month);

// Date-only deadlines do not shift at midnight. Timestamps follow the local date shown in the list.
const dateKey = (value: string) => value.length === 10 ? value : localDate(new Date(value));
const monthLabel = (date: Date) => date.toLocaleDateString(undefined, { month: "long", year: "numeric" });

export function withinDates(value: string | null, selection: CalendarSelection) {
  if (!hasPeriod(selection)) return true;
  if (!value) return false;
  const [year, month] = dateKey(value).split("-");
  return (!selection.year || year === selection.year) && (!selection.month || month === selection.month);
}

/** Undated items stay at the end in either direction. */
export function compareDates(a: string | null, b: string | null, order: DateOrder) {
  if (!order || a === b) return 0;
  if (!a) return 1;
  if (!b) return -1;
  const difference = Date.parse(a) - Date.parse(b);
  return order === "earliest" ? difference : -difference;
}

type CalendarFilterProps = { hideOrder?: boolean; value: CalendarSelection; onChange: (next: CalendarSelection) => void; dateLabel: string; dates: readonly (string | null)[] };
const compactField = "field min-h-8! rounded-lg! px-2! py-1! md:text-sm!";

type TaskShortcuts = { due: DueFilter; onSelect: (due: DueFilter) => void };

export function CalendarFilter({ hideOrder, value, onChange, dateLabel, dates, shortcuts }: CalendarFilterProps & { shortcuts?: TaskShortcuts }) {
  const [shown, setShown] = useState(false);
  const anchor = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();
  const today = new Date();
  const period = [MONTHS.find((month) => month.id === value.month)?.label, value.year].filter(Boolean).join(" ");
  const shortcut = shortcuts?.due && DUE_FILTERS.find(option => option.id === shortcuts.due)?.label;
  const label = shortcut || period || monthLabel(today);
  const shortMonth = value.month ? new Date(2000, Number(value.month)-1, 1) : today;
  const compactLabel = period ? [value.month && shortMonth.toLocaleDateString(undefined, { month: "short" }), value.year].filter(Boolean).join(" ")
    : today.toLocaleDateString(undefined, { month: "short", year: "numeric" });
  const description = ["Calendar", label, !period && !shortcut && "all dates shown", value.order && `${value.order} first`].filter(Boolean).join(", ");
  const active = !!shortcut || hasPeriod(value) || !!value.order;

  useEffect(() => {
    if (!shown) return;
    function fit() {
      if (!anchor.current || !panel.current) return;
      const space = window.innerHeight - Math.max(0, anchor.current.getBoundingClientRect().bottom);
      panel.current.style.setProperty("--calendar-space", `${space}px`);
    }
    function dismissOutside(event: PointerEvent) {
      if (!anchor.current?.contains(event.target as Node)) setShown(false);
    }
    fit();
    panel.current?.focus({ preventScroll: true });
    document.addEventListener("pointerdown", dismissOutside);
    window.addEventListener("resize", fit);
    window.addEventListener("scroll", fit, { passive: true });
    return () => {
      document.removeEventListener("pointerdown", dismissOutside);
      window.removeEventListener("resize", fit);
      window.removeEventListener("scroll", fit);
    };
  }, [shown]);

  function close() {
    setShown(false);
    trigger.current?.focus({ preventScroll: true });
  }

  return <div ref={anchor} className="relative"
    onBlur={(event) => { if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setShown(false); }}
    onKeyDown={(event) => {
      if (!shown || event.key !== "Escape" || event.defaultPrevented) return;
      event.preventDefault();
      close();
    }}>
    <button ref={trigger} type="button" aria-label={description} aria-haspopup="dialog" aria-expanded={shown} aria-controls={shown ? id : undefined}
      className={`btn-quiet ${active ? "bg-accent-soft! inset-ring inset-ring-accent" : ""}`} onClick={() => setShown(!shown)}>
      <Icon name="calendar" className="size-4" /><span className="hidden sm:inline">{label}</span><span className="sm:hidden">{shortcut || compactLabel}</span>
      <Icon name={shown ? "up" : "down"} className="size-4" />
    </button>
    {shown && (
      <div ref={panel} id={id} role="dialog" aria-labelledby={`${id}-title`} tabIndex={-1}
        className="absolute right-0 top-full z-40 mt-2 max-h-[calc(var(--calendar-space,60dvh)-1rem-var(--tabbar-height))] w-[min(19.5rem,calc(100vw-2rem))] overflow-y-auto overscroll-contain rounded-2xl border border-line bg-surface p-3 shadow-xl outline-none md:max-h-[calc(var(--calendar-space,60dvh)-1rem)]">
        <div className="mb-2 flex items-center justify-between">
          <h2 id={`${id}-title`} className="text-sm font-semibold">Calendar</h2>
          <button type="button" aria-label="Close" className="pressable grid size-8 place-items-center rounded-full text-muted hover:bg-sunken hover:text-ink" onClick={close}>
            <Icon name="close" className="size-4" />
          </button>
        </div>
        {shortcuts && <div role="group" aria-label="Task deadlines" className="mb-3 flex flex-wrap gap-1">
          {DUE_FILTERS.filter(option => option.id && option.id !== "none").map(option =>
            <button key={option.id} type="button" aria-pressed={shortcuts.due === option.id}
              className="min-h-8 flex-1 whitespace-nowrap rounded-lg bg-sunken px-2 text-xs hover:underline aria-pressed:bg-accent aria-pressed:text-accent-ink"
              onClick={() => { shortcuts.onSelect(option.id); close(); }}>{option.label}</button>)}
        </div>}
        <CalendarView hideOrder={hideOrder} value={value} dateLabel={dateLabel} dates={dates} today={today} onChange={(next) => { onChange(next); close(); }} />
      </div>
    )}
  </div>;
}

function CalendarView({ hideOrder, value, today, dates, dateLabel, onChange }: CalendarFilterProps & { today: Date }) {
  const [view, setView] = useState(() => new Date(value.year ? Number(value.year) : today.getFullYear(), value.month ? Number(value.month) - 1 : today.getMonth(), 1));
  const [period, setPeriod] = useState<Period>(() => value.year && !value.month ? "year" : !value.year && value.month ? "any-year" : !hasPeriod(value) && value.order ? "all" : "month");
  const [order, setOrder] = useState(value.order);
  const month = MONTHS[view.getMonth()];
  const year = String(view.getFullYear());
  const days = calendarDays(view);
  const current = localDate(today);
  const counts = new Map<string, number>();
  for (const date of dates) {
    if (!date) continue;
    const key = dateKey(date);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const years = [...new Set([String(today.getFullYear()), year, ...Array.from(counts.keys(), (key) => key.slice(0, 4))])]
    .filter((item) => /^\d{4}$/.test(item)).sort((a, b) => Number(b) - Number(a));
  const step = (delta: number) => setView(new Date(view.getFullYear(), view.getMonth() + delta, 1));
  const arrow = "pressable grid size-8 shrink-0 place-items-center rounded-full text-muted hover:bg-sunken hover:text-ink";

  return <form className="space-y-2.5" onSubmit={(event) => {
    event.preventDefault();
    onChange({ year: period === "year" || period === "month" ? year : "", month: period === "month" || period === "any-year" ? month.id : "", order });
  }}>
    <div className="flex items-center justify-between gap-1.5">
      <button type="button" aria-label="Previous month" className={arrow} onClick={() => step(-1)}><Icon name="back" className="size-4" /></button>
      <div className="flex min-w-0 items-center justify-center gap-1.5">
        <select aria-label="Month" className={`${compactField} min-w-0`} value={month.id} onChange={(event) => setView(new Date(Number(year), Number(event.target.value) - 1, 1))}>
          {MONTHS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
        </select>
        <select aria-label="Year" className={`${compactField} w-auto! shrink-0`} value={year} onChange={(event) => setView(new Date(Number(event.target.value), view.getMonth(), 1))}>
          {years.map((item) => <option key={item} value={item}>{item}</option>)}
        </select>
      </div>
      <button type="button" aria-label="Next month" className={arrow} onClick={() => step(1)}><Icon name="forward" className="size-4" /></button>
    </div>
    <div className="rounded-xl border border-line p-1.5">
      <p className="sr-only" aria-live="polite">{monthLabel(view)}</p>
      <table className="w-full table-fixed text-center text-xs" aria-label={monthLabel(view)}>
        <thead><tr>{CALENDAR_WEEK.map((day) => <th key={day.full} scope="col" aria-label={day.full} className="pb-1 font-medium text-muted">{day.short}</th>)}</tr></thead>
        <tbody>{Array.from({ length: days.length / 7 }, (_, week) => <tr key={week}>
          {days.slice(week * 7, week * 7 + 7).map((day) => {
            const key = localDate(day);
            const here = day.getMonth() === view.getMonth();
            const count = here ? counts.get(key) ?? 0 : 0;
            const isToday = key === current;
            return <td key={key} className="py-0.5">
              <time dateTime={key} aria-current={isToday ? "date" : undefined} title={count ? `${count} ${count === 1 ? "item" : "items"}` : undefined}
                className={`relative mx-auto grid size-6 place-items-center rounded-full tabular ${isToday ? "bg-accent font-semibold text-accent-ink" : count ? "bg-accent-soft font-semibold text-accent" : here ? "text-ink" : "text-muted/65"}`}>
                {day.getDate()}{count > 0 && <><span className="sr-only">, {count} {count === 1 ? "item" : "items"}</span><span aria-hidden="true" className={`absolute bottom-0.5 size-1 rounded-full ${isToday ? "bg-accent-ink" : "bg-accent"}`} /></>}
              </time>
            </td>;
          })}
        </tr>)}</tbody>
      </table>
      <p className="mt-1 flex items-center justify-center gap-1.5 text-xs text-muted"><span aria-hidden="true" className="size-1.5 rounded-full bg-accent" />{dateLabel}</p>
    </div>

    <div className={hideOrder ? "" : "grid grid-cols-2 gap-2"}>
      <Field label="Show"><select className={compactField} value={period} onChange={(event) => setPeriod(event.target.value as Period)}>
        <option value="month">Selected month</option><option value="year">Selected year</option><option value="any-year">Month in any year</option><option value="all">All dates</option>
      </select></Field>
      {!hideOrder && <Field label="Date order"><select className={compactField} value={order} onChange={(event) => setOrder(event.target.value as DateOrder)}>
        <option value="">Default order</option><option value="earliest">Earliest first</option><option value="latest">Latest first</option>
      </select></Field>}
    </div>
    <div className="flex flex-wrap justify-end gap-2">
      <button type="button" className="btn-quiet min-h-8! px-3! py-1! text-sm!" onClick={() => onChange(ANY_DATE)}>Reset calendar</button>
      <button type="submit" className="btn-primary min-h-8! px-3! py-1! text-sm!">Apply</button>
    </div>
  </form>;
}
