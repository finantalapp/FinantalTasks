// Calendar days travel as "YYYY-MM-DD" strings, so no time zone can shift them.

const utc = (day: string) => Date.parse(`${day}T00:00:00Z`);

export const isDay = (v: unknown): v is string =>
  typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(utc(v)) &&
  new Date(utc(v)).toISOString().startsWith(v);

export const dayIn = (timeZone: string, at = new Date()) =>
  new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(at);

export const addDays = (day: string, n: number) => new Date(utc(day) + n * 86_400_000).toISOString().slice(0, 10);

export const daysBetween = (from: string, to: string) => Math.round((utc(to) - utc(from)) / 86_400_000);

export type Pace = { elapsed: number; gap: number; behind: boolean };

/**
 * Where today falls between the received and due dates, as a percentage, compared with progress.
 * gap > 0 means the work is ahead of the calendar.
 */
export function pace(
  task: { received_on: string; due_on: string | null; progress: number; status: string },
  today: string,
): Pace | null {
  if (!task.due_on || task.status === "completed") return null;
  const total = daysBetween(task.received_on, task.due_on) + 1;
  const spent = daysBetween(task.received_on, today);
  const elapsed = Math.round(Math.min(1, Math.max(0, spent / total)) * 100);
  const gap = task.progress - elapsed;
  return { elapsed, gap, behind: gap <= -15 };
}

export const isOverdue = (task: { due_on: string | null; status: string }, today: string) =>
  task.status !== "completed" && !!task.due_on && task.due_on < today;
