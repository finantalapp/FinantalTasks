import { getI18n } from "@/lib/i18n/server";
import { fill } from "@/lib/i18n";
import { change, noteGroups, type Snapshot } from "@/lib/reports/snapshot";
import { statusColor, Status } from "./task-bits";

/** Renders a report from its snapshot alone; used for both the preview and the archive. */
export async function ReportView({ report, showSummary = true }: { report: Snapshot; showSummary?: boolean }) {
  const { t, f } = await getI18n();
  return (
    <article className="panel divide-y divide-line">
      {showSummary && report.summary && (
        <section className="p-5"><h2 className="mb-1 font-semibold">{t.reports.summary}</h2><p dir="auto" className="whitespace-pre-wrap wrap-anywhere">{report.summary}</p></section>
      )}
      {/* Sized by this panel, not the screen: a form can sit beside it. */}
      <section className="@container p-5">
        <h2 className="mb-1 font-semibold">{t.reports.tasks}</h2>
        {report.tasks.length ? (
          <ul className="divide-y divide-line">
            {report.tasks.map((task) => (
              <li key={task.number} className="grid grid-cols-[1fr_auto] items-center gap-x-5 gap-y-1 py-3 last:pb-0 @xl:grid-cols-[minmax(0,1fr)_6rem_5.500rem_7.500rem]">
                <div className="col-span-2 min-w-0 @xl:col-span-1">
                  <p className="font-semibold wrap-anywhere">{task.title}</p>
                  <p className="flex flex-wrap gap-x-3 text-sm text-muted">
                    <span className="num" dir="ltr">#{task.number}</span>
                    {/* Reports archived before task types existed carry none. */}
                    {task.origin && <span>{t.origin[task.origin]}</span>}
                    {task.due_on && <span>{t.tasks.due}: {f.day(task.due_on)}</span>}
                    {task.overdue && <span className="font-semibold text-danger">{t.reports.overdue}</span>}
                  </p>
                </div>
                <Status value={task.status} t={t} />
                <div aria-hidden className="hidden h-2 overflow-hidden rounded-full bg-sunken @xl:flex">
                  {/* Solid: where the day began. Lighter: what the day added. */}
                  <span style={{ width: `${Math.min(task.progress, task.progress_before)}%`, background: statusColor[task.status] }} />
                  <span style={{ width: `${change(task)}%`, background: statusColor[task.status], opacity: 0.5 }} />
                </div>
                <p className="num text-end"><span className="font-semibold">{task.progress}%</span>{change(task) > 0 && <span className="ms-2 text-sm font-semibold text-(--done)">{fill(t.reports.change, { n: change(task) })}</span>}</p>
              </li>
            ))}
          </ul>
        ) : <p className="text-muted">{t.reports.tasksEmpty}</p>}
      </section>
      {noteGroups(report, t).map((g) => (
        <section key={g.kind} className="p-5">
          <h2 className="mb-2 font-semibold">{g.title}</h2>
          <ul className="space-y-3">
            {g.items.map((n, i) => (
              <li key={i} className={`border-s-2 ps-3 ${g.kind === "note" || n.resolved ? "border-line" : "border-danger"}`}>
                <p dir="auto" className="whitespace-pre-wrap wrap-anywhere">{n.body}</p>
                <p className="text-sm text-muted">{[n.task_title, n.resolved && n.kind !== "note" ? t.reports.resolved : null].filter(Boolean).join(" · ")}</p>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </article>
  );
}
