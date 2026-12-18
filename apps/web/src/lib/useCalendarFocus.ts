import { useRef, type KeyboardEvent } from "react";
import { localDate } from "@cohivra/shared";

/** One tab stop per calendar, including when the arrows cross month boundaries. */
export function useCalendarFocus(day: string, select: (next: string) => void) {
  const restore = useRef(false);
  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const by = { ArrowUp: -7, ArrowDown: 7, ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!by) return;
    event.preventDefault();
    const next = new Date(day + "T12:00");
    next.setDate(next.getDate() + by);
    restore.current = true;
    select(localDate(next));
  }
  return (key: string) => ({
    tabIndex: key === day ? 0 : -1,
    onKeyDown,
    ref(button: HTMLButtonElement | null) {
      if (button && key === day && restore.current) {
        restore.current = false;
        button.focus();
      }
    },
  });
}
