import Link from "next/link";
import type { ReactNode } from "react";
import type { Database } from "@/lib/database.types";
import type { getI18n } from "@/lib/i18n/server";
import { Approval, Due, PaceBar, Priority, Status } from "./task-bits";

type Row = Pick<Database["public"]["Tables"]["tasks"]["Row"],
  "id" | "number" | "title" | "status" | "progress" | "priority" | "received_on" | "due_on" | "completed_at" | "origin" | "approval"> & { assignee: { full_name: string } | null };
type I18n = Awaited<ReturnType<typeof getI18n>>;

export function TaskList({ tasks, i18n: { t, f, today }, showAssignee = true }: { tasks: Row[]; i18n: I18n; showAssignee?: boolean }) {
  return (
    <ul className="panel divide-y divide-line">
      {tasks.map((task) => (
        <li key={task.id} className="relative grid grid-cols-[1fr_auto] items-center gap-x-5 gap-y-1.5 px-4 py-3 first:rounded-t-xl last:rounded-b-xl hover:bg-brand-soft/40 md:grid-cols-[minmax(0,1fr)_5.500rem_11rem_3rem]">
          <div className="col-span-2 min-w-0 md:col-span-1">
            <Link href={`/tasks/${task.id}`} className="font-semibold wrap-anywhere after:absolute after:inset-0">{task.title}</Link>
            <p className="flex flex-wrap items-center gap-x-3 text-sm">
              <span className="num text-muted" dir="ltr">#{task.number}</span>
              {showAssignee && <span>{task.assignee?.full_name ?? t.tasks.unclaimed}</span>}
              <span className="text-muted">{t.origin[task.origin]}</span>
              <Due task={task} today={today} t={t} f={f} />
              <Priority value={task.priority} t={t} />
              <Approval value={task.approval} t={t} />
            </p>
          </div>
          <div className="col-span-2 md:col-span-1"><Status value={task.status} t={t} /></div>
          <PaceBar task={task} today={today} t={t} />
          <span className="num text-end font-semibold">{task.progress}%</span>
        </li>
      ))}
    </ul>
  );
}

export function Pager({ page, total, size, href, t }: { page: number; total: number; size: number; href: (page: number) => string; t: I18n["t"] }) {
  const pages = Math.ceil(total / size);
  if (pages < 2) return null;
  const link = (to: number, label: ReactNode) =>
    to >= 1 && to <= pages ? <Link href={href(to)} className="font-semibold text-brand">{label}</Link> : <span className="text-muted">{label}</span>;
  return (
    <nav className="mt-4 flex items-center justify-center gap-6">
      {link(page - 1, t.common.previous)}
      <span className="num text-sm text-muted">{t.common.page.replace("{n}", String(page)).replace("{total}", String(pages))}</span>
      {link(page + 1, t.common.next)}
    </nav>
  );
}

/** Rebuilds the current filters with another page number. */
export const pageHref = (path: string, filters: Record<string, string>) => (page: number) =>
  `${path}?${new URLSearchParams([...Object.entries(filters).filter(([, v]) => v), ["page", String(page)]])}`;
