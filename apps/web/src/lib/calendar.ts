export const CALENDAR_WEEK = Array.from({ length: 7 }, (_, i) => {
  const day = new Date(2023, 0, 1 + i);
  return {
    short: day.toLocaleDateString(undefined, { weekday: "short" }),
    full: day.toLocaleDateString(undefined, { weekday: "long" }),
  };
});

export function calendarDays(month: Date) {
  const year = month.getFullYear();
  const index = month.getMonth();
  const start = new Date(year, index, 1).getDay();
  const length = new Date(year, index + 1, 0).getDate();
  return Array.from({ length: Math.ceil((start + length) / 7) * 7 }, (_, i) => new Date(year, index, 1 - start + i));
}
