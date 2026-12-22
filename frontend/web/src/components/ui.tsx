import { Link } from "react-router-dom";
import { createContext, useContext, useId, useCallback, useEffect, useRef, useState, ViewTransition, type Dispatch, type SetStateAction, type InputHTMLAttributes, type PointerEvent, type ReactNode } from "react";
import { initials, priorityLabel, type Priority } from "@cohivra/shared";
import { priorityOrder } from "@/lib/priority";
import { Icon, type IconName } from "./icons";

const PAGE_MOTION = { "nav-forward": "push", "nav-back": "pop", default: "tab" };

/** Desktop navigation skips these animations in workspace.css. */
export function PageTransition({ children }: { children: ReactNode }) {
  return (
    <ViewTransition enter={PAGE_MOTION} exit={PAGE_MOTION} update="none" default="none">
      <div>{children}</div>
    </ViewTransition>
  );
}

/**
 * Lets one list item glide to its new place, or arrive and leave, when deferred data changes.
 * Set `still` while a sheet is open, because transition layers paint above dialogs.
 * Set `steady` on rows with controls: an edit inside the row then animates nothing, because input made
 * during a transition would be ignored.
 */
export function Glide({ id, still, steady, children }: { id: string; still?: boolean; steady?: boolean; children: ReactNode }) {
  const move = still ? "none" : "auto";
  return (
    <ViewTransition name={id} share={move} update={steady ? "none" : move} enter={still ? "none" : "arrive"} exit={still ? "none" : "leave"} default="none">
      {children}
    </ViewTransition>
  );
}

/** Keep a page's title and controls together. On short screens let only the
 * excess scroll away, so results and keyboard focus remain reachable. */
export function PageTools({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = ref.current!;
    const observer = new ResizeObserver(() => {
      const height = node.offsetHeight + "px";
      node.style.setProperty("--tools-height", height);
      document.documentElement.style.setProperty("--tools-height", height);
    });
    observer.observe(node);
    return () => {
      observer.disconnect();
      document.documentElement.style.removeProperty("--tools-height");
    };
  }, []);
  return <div className="page-tools" ref={ref}>{children}</div>;
}

/** Navigation and workflow actions only. The document title lives on the sheet. */
export function EditorBar({ href, label, children }: { href: string; label: string; children?: ReactNode }) {
  return (
    <header className="mb-2 flex flex-wrap items-center gap-2">
      <Link to={href} className="pressable -ml-1.5 mr-auto inline-flex min-h-11 items-center gap-0.5 pr-2 text-[0.9375rem] font-medium text-accent md:min-h-8">
        <Icon name="back" />{label}
      </Link>
      {children}
    </header>
  );
}

export function PhonePageTitle({ title, back = { href: "/me", label: "More" } }: { title: string; back?: { href: string; label: string } }) {
  return <div className="flex min-w-0 items-center">
    <Link to={back.href} aria-label={`Back to ${back.label}`} className="pressable -ml-3 grid size-11 shrink-0 place-items-center rounded-full hover:bg-sunken">
      <Icon name="back" className="size-6" />
    </Link>
    <h1>{title}</h1>
  </div>;
}

export function PageHeader({ title, note, back, morph, calendar, children }: { title: string; note?: string; back?: { href: string; label: string }; morph?: string; calendar?: ReactNode; children?: ReactNode }) {
  const heading = <h1>{title}</h1>;
  return (
    <header className="page-heading section-heading">
      {back && (
        <Link to={back.href} className="pressable -ml-1.5 mb-1 inline-flex min-h-11 items-center gap-0.5 pr-2 text-[0.9375rem] font-medium text-accent md:min-h-8">
          <Icon name="back" />{back.label}
        </Link>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="heading-copy min-w-0">
          {morph ? <ViewTransition name={morph} share="auto" default="none">{heading}</ViewTransition> : heading}
          {note && <p className="mt-1 text-sm text-muted">{note}</p>}
        </div>
        {(children || calendar) && <div className="heading-actions flex flex-wrap items-center justify-end gap-2">{children}{calendar}</div>}
      </div>
    </header>
  );
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  if (!action) return <h2 className="mb-2.5">{children}</h2>;
  return (
    <div className="panel-heading">
      <h2>{children}</h2>
      <span className="text-sm font-semibold">{action}</span>
    </div>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="eyebrow mb-1.5 block px-1">{label}</span>
      {children}
    </label>
  );
}

export function SearchField({ label, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return (
    <span className="relative block w-full max-w-sm">
      <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 size-[1.125rem] -translate-y-1/2 text-muted" />
      <input type="search" aria-label={label} {...props} className="field pl-10!" />
    </span>
  );
}

/** A drop-down filter. It lights up while it is narrowing the list. */
export function Filter({ label, value, options, onChange }: { label: string; value: string; options: readonly { id: string; label: string }[]; onChange: (v: string) => void }) {
  return (
    <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className={`field w-auto max-w-52 ${value ? "border-accent! bg-accent-soft! font-semibold" : ""}`}>
      {options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
    </select>
  );
}

/** Phone searches share a row with the project picker. Desktop filters stay in the main toolbar. */
export function ProjectSearchRow({ phone, children }: { phone: boolean; children: ReactNode }) {
  return phone ? <div className="project-search-row">{children}</div> : <>{children}</>;
}

/** Keep the common filters visible. Never hide the number of active refinements. */
export function MoreFilters({ values, children }: { values: unknown[]; children: ReactNode }) {
  const count = values.filter(Boolean).length;
  const [expanded, setExpanded] = useState(count > 0);
  const id = useId();
  return <>
    <button type="button" className="btn-quiet" aria-expanded={expanded} aria-controls={id} onClick={() => setExpanded(!expanded)}>
      <Icon name="settings" className="size-4" />More filters{count ? ` (${count})` : ""}
      <Icon name={expanded ? "up" : "down"} className="size-3.5" />
    </button>
    <div id={id} className={expanded ? "order-last flex w-full flex-wrap items-center gap-2" : "hidden"}>{children}</div>
  </>;
}

/** Search and filters in one row, with a single way back to everything. */
export function FilterBar({ active, onClear, children }: { active: boolean; onClear: () => void; children: ReactNode }) {
  return (
    <div role="search" className="mb-4 flex flex-wrap items-center gap-2">
      {children}
      {active && <button type="button" className="btn-quiet rise" onClick={onClear}><Icon name="close" className="size-3.5" />Clear filters</button>}
    </div>
  );
}

export function CopyButton({ text, label = "Copy", className = "btn-quiet", onError }: { text: () => string; label?: string; className?: string; onError: (e: unknown) => void }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1800);
    return () => clearTimeout(timer);
  }, [copied]);
  return (
    <button type="button" className={className} aria-live="polite" onClick={async () => { try { await navigator.clipboard.writeText(text()); setCopied(true); } catch (error) { onError(error); } }}>
      <Icon name={copied ? "done" : "copy"} className="size-4" />{copied ? "Copied" : label}
    </button>
  );
}

export function Segmented<V extends string>({ label, options, value, onChange }: { label: string; options: { id: V; label: string }[]; value: V; onChange: (v: V) => void }) {
  const index = Math.max(0, options.findIndex((o) => o.id === value));
  return (
    <div role="group" aria-label={label} className="segments relative grid auto-cols-fr grid-flow-col rounded-[0.7rem] bg-sunken p-0.5">
      <span aria-hidden="true" className="slider inset-y-0.5 left-0.5 rounded-[0.6rem] bg-raised shadow-[0_1px_4px_rgb(0_0_0/0.16)]"
        style={{ width: `calc((100% - 4px) / ${options.length})`, translate: `${index * 100}% 0` }} />
      {options.map((o) => (
        <button key={o.id} type="button" aria-pressed={o.id === value} onClick={() => onChange(o.id)}
          className={`relative min-h-11 min-w-0 whitespace-normal px-2 py-1 text-sm leading-tight transition-colors md:min-h-8 md:px-4 ${o.id === value ? "font-semibold text-ink" : "font-medium text-muted"}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Empty({ icon, children }: { icon?: IconName; children: ReactNode }) {
  return (
    <div className="rise flex flex-col items-center gap-3 px-6 py-10 text-center text-[0.9375rem] text-muted">
      {icon && <span className="flex size-12 items-center justify-center rounded-full bg-accent-soft text-accent"><Icon name={icon} className="size-6" /></span>}
      <p>{children}</p>
    </div>
  );
}

export function Avatar({ name, large, picture }: { name: string; large?: boolean; picture?: string | null }) {
  const [failed, setFailed] = useState("");
  return (
    <span role="img" title={name} aria-label={name} data-tone={name === "Me" ? 0 : ((name.charCodeAt(0) || 0) + name.length) % 4} className={`studio-avatar inline-flex shrink-0 items-center justify-center rounded-full bg-accent-soft font-semibold text-accent ${large ? "size-10 text-sm" : "size-7 text-[11px]"}`}>
      {picture && picture !== failed
        ? <img alt="" referrerPolicy="no-referrer" className="size-full object-cover" style={{ borderRadius: "inherit" }} src={picture} onError={() => setFailed(picture)} />
        : name === "Unassigned" ? "–" : initials(name)}
    </span>
  );
}

export function PriorityTag({ priority }: { priority: Priority }) {
  return <span className="priority" data-priority={priority}>{priorityLabel(priority)}</span>;
}

type PrioritySelectProps = {
  label?: string; disabled?: boolean; variant?: "field" | "cell";
  value: Priority; onChange: (priority: Priority) => void;
};

export function PrioritySelect(props: PrioritySelectProps) {
  const style = props.variant === "cell" ? "cell-select" : "field";
  return (
    <select className={`priority-select ${style}`} aria-label={props.label} disabled={props.disabled}
      value={props.value} data-priority={props.value}
      onChange={e => props.onChange(e.target.value as Priority)}>
      {priorityOrder.map(id => <option key={id} value={id} data-priority={id}>{priorityLabel(id)}</option>)}
    </select>
  );
}

/**
 * A sheet that rises from the bottom on phones and pops in at the centre on wider screens.
 * `children` receives `close`, which plays the exit animation before `onClose` runs.
 */
// Only the topmost modal can receive input while showModal() is active.
export const DialogStack = createContext<Dispatch<SetStateAction<HTMLDialogElement[]>> | null>(null);

export function Modal({ title, onClose, children, footer }: {
  title: string; onClose: () => void; children: (close: () => void) => ReactNode; footer?: (close: () => void) => ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const setDialogs = useContext(DialogStack);
  const drag = useRef<{ y: number; at: number } | null>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    setDialogs?.(stack => [...stack, dialog]);
    return () => setDialogs?.(stack => stack.filter(item => item !== dialog));
  }, [setDialogs]);
  const [closing, setClosing] = useState(false);
  const close = useCallback(() => setClosing(true), []);
  // The exit animation is keyed off data-closing; close for real once it has finished.
  useEffect(() => {
    const dialog = ref.current;
    if (!closing || !dialog) return;
    void Promise.allSettled(dialog.getAnimations().map((a) => a.finished)).then(() => dialog.close());
  }, [closing]);

  // Phones: drag the header down to dismiss.
  function grab(e: PointerEvent<HTMLDivElement>) {
    if (window.matchMedia("(min-width: 48rem)").matches || (e.target as Element).closest("button")) return;
    drag.current = { y: e.clientY, at: e.timeStamp };
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function pull(e: PointerEvent) {
    if (!drag.current || !ref.current) return;
    ref.current.style.transition = "none";
    ref.current.style.translate = `0 ${Math.max(0, e.clientY - drag.current.y)}px`;
  }
  function release(e: PointerEvent) {
    const start = drag.current;
    const dialog = ref.current;
    drag.current = null;
    if (!start || !dialog) return;
    const distance = e.clientY - start.y;
    const speed = distance / Math.max(1, e.timeStamp - start.at);
    if (e.type !== "pointercancel" && (distance > 120 || (distance > 32 && speed > 0.6))) return close();
    dialog.style.transition = "translate var(--t-move) var(--ease-glide)";
    dialog.style.translate = "0 0";
  }

  return (
    <dialog ref={ref} onClose={onClose} onCancel={(e) => { e.preventDefault(); close(); }} data-closing={closing ? "" : undefined} aria-label={title} className="sheet">
      <div onPointerDown={grab} onPointerMove={pull} onPointerUp={release} onPointerCancel={release} className="touch-none border-b border-line px-5 pb-3 pt-2 md:touch-auto md:pt-4">
        <span aria-hidden="true" className="mx-auto mb-2 block h-1.5 w-10 rounded-full bg-line md:hidden" />
        <div className="flex items-center justify-between gap-3">
          <h2 className="truncate text-xl font-bold tracking-[-0.015em]">{title}</h2>
          <button type="button" aria-label="Close" className="pressable flex size-9 shrink-0 items-center justify-center rounded-full bg-sunken text-muted" onClick={close}>
            <Icon name="close" className="size-4" />
          </button>
        </div>
      </div>
      <div className={`min-h-0 overflow-y-auto overscroll-contain p-5 ${footer ? "" : "pb-[max(1.25rem,env(safe-area-inset-bottom))]"}`}>{children(close)}</div>
      {footer && <footer className="shrink-0 border-t border-line bg-surface px-5 pt-3 pb-[max(.75rem,env(safe-area-inset-bottom))]">{footer(close)}</footer>}
    </dialog>
  );
}
