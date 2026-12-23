import type { Database } from "@/lib/database.types";
import type { Pace } from "@/lib/dates";
import { daysBetween, isOverdue, pace } from "@/lib/dates";
import { fill, type Dictionary, type formats } from "@/lib/i18n";

type Enums = Database["public"]["Enums"];
export type TaskStatus = Enums["task_status"];
type Dated = { received_on: string; due_on: string | null; progress: number; status: TaskStatus };

export const statusColor: Record<TaskStatus, string> = {
  not_started: "var(--idle)", in_progress: "var(--active)", paused: "var(--paused)", completed: "var(--done)",
};

export const Status = ({ value, t }: { value: TaskStatus; t: Dictionary }) => (
  <span className="inline-flex items-center gap-1.5 text-sm whitespace-nowrap">
    <span aria-hidden className="size-2.5 rounded-full" style={{ background: statusColor[value] }} />
    {t.status[value]}
  </span>
);

/** Only the priorities that should change someone's plans are given weight. */
export const Priority = ({ value, t }: { value: Enums["task_priority"]; t: Dictionary }) => (
  <span className={`text-sm whitespace-nowrap ${value === "urgent" ? "rounded bg-danger-soft px-1.5 font-semibold text-danger" : value === "high" ? "font-semibold" : "text-muted"}`}>
    {t.priority[value]}
  </span>
);

const approvalColor = { pending: "var(--now)", changes_requested: "var(--paused)", approved: "var(--done)", rejected: "var(--danger)" };

/** Whether a proposal may go ahead. A square, where the work status is a dot, so the two are not confused. */
export const Approval = ({ value, t }: { value: Enums["approval_status"]; t: Dictionary }) =>
  value === "not_required" ? null : (
    <span className="inline-flex items-center gap-1.5 text-sm whitespace-nowrap">
      <span aria-hidden className="size-2.5 rounded-xs" style={{ background: approvalColor[value] }} />
      {t.approval[value]}
    </span>
  );

/** Type of a task and who started it, e.g. "Available, published by Khalid". */
export const originText = (task: { origin: Enums["task_origin"]; assigner?: { full_name: string } | null }, t: Dictionary) =>
  fill(t.tasks.source[task.origin], { name: task.assigner?.full_name });

export function PaceBar({ task, today, t }: { task: Dated; today: string; t: Dictionary }) {
  const p = pace(task, today);
  return (
    <div className="pace" role="img" aria-label={`${task.progress}%${p ? `. ${paceText(p, t)}` : ""}`} title={p ? paceText(p, t) : undefined}>
      <div className="pace-rail">
        <div className="pace-fill" style={{ width: `${task.progress}%`, background: statusColor[task.status] }} />
      </div>
      {p && <span className="pace-now" style={{ insetInlineStart: `${p.elapsed}%` }} />}
    </div>
  );
}

export const paceText = (p: Pace, t: Dictionary) =>
  Math.abs(p.gap) < 15 ? t.tasks.onPace : fill(p.gap < 0 ? t.tasks.behind : t.tasks.ahead, { n: Math.abs(p.gap) });

export function Due({ task, today, t, f }: { task: Dated & { completed_at?: string | null }; today: string; t: Dictionary; f: ReturnType<typeof formats> }) {
  if (task.status === "completed")
    return <span className="text-muted">{task.completed_at ? fill(t.tasks.doneOn, { date: f.time(task.completed_at) }) : t.status.completed}</span>;
  if (!task.due_on) return <span className="text-muted">{t.tasks.noDue}</span>;
  const n = daysBetween(today, task.due_on);
  if (isOverdue(task, today)) return <span className="font-semibold text-danger" title={f.day(task.due_on)}>{fill(t.tasks.lateBy, { days: f.count("day", -n) })}</span>;
  return (
    <span className="text-muted" title={f.day(task.due_on)}>
      {n === 0 ? t.tasks.dueToday : n === 1 ? t.tasks.dueTomorrow : n <= 14 ? fill(t.tasks.dueIn, { days: f.count("day", n) }) : f.day(task.due_on)}
    </span>
  );
}
