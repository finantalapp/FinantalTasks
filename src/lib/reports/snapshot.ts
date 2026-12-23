import type { Database } from "@/lib/database.types";
import { fill, type Dictionary, type formats } from "@/lib/i18n";

type Enums = Database["public"]["Enums"];

/** Shape written by private.build_report() in the database. */
export type Snapshot = {
  version: 1;
  date: string;
  author: { id: string; name: string; job_title: string };
  summary: string;
  tasks: {
    number: number; title: string; origin?: Enums["task_origin"]; status: Enums["task_status"]; priority: Enums["task_priority"];
    progress: number; progress_before: number; received_on: string; due_on: string | null; overdue: boolean;
  }[];
  notes: {
    kind: Enums["note_kind"]; body: string; task_number: number | null; task_title: string | null; resolved: boolean; created_at: string;
  }[];
};

export type ReportContext = { t: Dictionary; f: ReturnType<typeof formats>; rtl: boolean };

export const noteGroups = (s: Snapshot, t: Dictionary) =>
  ([["blocker", t.reports.blockers], ["support", t.reports.support], ["note", t.reports.notes]] as const)
    .map(([kind, title]) => ({ kind, title, items: s.notes.filter((n) => n.kind === kind) }))
    .filter((g) => g.items.length > 0);

export const change = (task: Snapshot["tasks"][number]) => Math.max(0, task.progress - task.progress_before);

/** Plain-text version, short enough for a chat message. */
export function reportText(s: Snapshot, { t, f, rtl }: ReportContext) {
  const lines = [`*${t.reports.title}: ${s.author.name}*`, f.longDay(s.date)];
  if (s.summary) lines.push("", s.summary);
  if (s.tasks.length) {
    lines.push("", `*${t.reports.tasks}*`);
    for (const task of s.tasks) {
      const up = change(task) ? ` (${fill(t.reports.change, { n: change(task) })})` : "";
      lines.push(`• ${task.title}: ${t.status[task.status]}${rtl ? "،" : ","} ${task.progress}%${up}`);
    }
  }
  for (const g of noteGroups(s, t)) lines.push("", `*${g.title}*`, ...g.items.map((n) => `• ${n.body}`));
  return lines.join("\n");
}
