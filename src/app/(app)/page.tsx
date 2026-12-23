import Link from "next/link";
import { statusColor } from "@/components/task-bits";
import { TaskList } from "@/components/task-list";
import { button, Empty, PageHeader } from "@/components/ui";
import { isStaff, requireMember } from "@/lib/auth";
import { statuses } from "@/lib/forms";
import { fill } from "@/lib/i18n";
import { getI18n } from "@/lib/i18n/server";
import { must, taskColumns, workable, type DashboardData } from "@/lib/queries";
import { db } from "@/lib/supabase/server";

export default async function DashboardPage() {
  const me = await requireMember();
  const i18n = await getI18n();
  const { t, f, today } = i18n;
  const supabase = await db();
  const staff = isStaff(me);
  let late = supabase.from("tasks").select(taskColumns).in("approval", workable).neq("status", "completed").or(`due_on.lt.${today},status.eq.paused`);
  if (!staff) late = late.eq("assignee_id", me.id);
  const [stats, attention] = await Promise.all([
    supabase.rpc("dashboard").then((r) => must(r) as unknown as DashboardData),
    late.order("due_on", { nullsFirst: false }).limit(6).then(must),
  ]);
  const todays = stats.members.find((m) => m.id === me.id)?.reports.find((r) => r.date === today);

  const figures = [
    { label: t.dashboard.overdue, value: stats.overdue, href: staff ? "/tasks?overdue=1" : "/my-tasks", alert: stats.overdue > 0 },
    { label: t.dashboard.support, value: stats.open_support, href: "/notes?kind=support&state=open" },
    { label: t.dashboard.blockers, value: stats.open_blockers, href: "/notes?kind=blocker&state=open" },
    { label: t.dashboard.progress, value: `${stats.open_progress}%` },
  ];

  return (
    <>
      <PageHeader title={fill(t.dashboard.hello, { name: me.full_name.split(" ")[0] })} note={f.longDay(today)}>
        <Link href="/tasks/new" className={button()}>{t.tasks.new}</Link>
      </PageHeader>

      {me.role === "developer" && (
        <section className={`mb-5 flex flex-wrap items-center justify-between gap-4 rounded-xl px-5 py-4 ${todays?.id ? "border border-line bg-surface" : "bg-brand text-on-brand"}`}>
          <div>
            <h2 className="font-semibold">{todays?.id ? t.dashboard.reportDone : t.dashboard.reportDue}</h2>
            {!todays?.id && <p className="text-sm opacity-85">{t.dashboard.reportDueSub}</p>}
          </div>
          <Link href={todays?.id ? `/reports/${todays.id}` : "/reports/compose"} className={todays?.id ? button("quiet") : "inline-flex min-h-10.5 items-center rounded-lg bg-surface px-4 font-semibold text-brand"}>
            {todays?.id ? t.dashboard.reportView : t.dashboard.reportOpen}
          </Link>
        </section>
      )}

      <section className="panel mb-8 grid lg:grid-cols-[1.25fr_1fr]">
        <div className="p-5">
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="font-semibold">{t.dashboard.statusTitle}</h2>
            <span className="num text-sm text-muted">{f.count("task", stats.total)}</span>
          </div>
          <div aria-hidden className="flex h-7 gap-0.5 overflow-hidden rounded-md bg-sunken">
            {statuses.map((s) => stats[s] > 0 && (
              <div key={s} title={`${t.status[s]}: ${stats[s]}`} style={{ flexGrow: stats[s], background: statusColor[s] }} />
            ))}
          </div>
          <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
            {statuses.map((s) => (
              <div key={s}>
                <dt className="flex items-center gap-1.5 text-sm text-muted"><span className="size-2.5 rounded-full" style={{ background: statusColor[s] }} />{t.status[s]}</dt>
                <dd className="num font-display text-2xl font-semibold">{stats[s]}</dd>
              </div>
            ))}
          </dl>
        </div>
        <ul className="grid grid-cols-2 border-t border-line lg:border-s lg:border-t-0">
          {figures.map((x, i) => {
            const body = (
              <>
                <span className={`num block font-display text-2xl font-semibold ${x.alert ? "text-danger" : ""}`}>{x.value}</span>
                <span className="text-sm text-muted">{x.label}</span>
              </>
            );
            const box = `block h-full px-5 py-3.5 ${i > 1 ? "border-t border-line" : ""} ${i % 2 ? "border-s border-line" : ""}`;
            return <li key={x.label}>{x.href ? <Link href={x.href} className={`${box} hover:bg-brand-soft/40`}>{body}</Link> : <div className={box}>{body}</div>}</li>;
          })}
        </ul>
      </section>

      {stats.members.length > 0 && (
        <section className="mb-8">
          <h2 className="mb-3 text-lg font-semibold">{staff ? t.dashboard.team : t.dashboard.mine}</h2>
          <div className="panel divide-y divide-line">
            {stats.members.map((m) => (
              <div key={m.id} className="grid grid-cols-3 items-center gap-x-5 gap-y-3 px-5 py-4 md:grid-cols-[minmax(0,1.300fr)_repeat(3,4.500rem)_auto]">
                <div className="col-span-3 min-w-0 md:col-span-1">
                  {staff ? <Link href={`/tasks?assignee=${m.id}`} className="font-semibold hover:text-brand">{m.name}</Link> : <span className="font-semibold">{m.name}</span>}
                </div>
                {([[t.dashboard.open, m.open], [t.dashboard.overdue, m.overdue], [t.dashboard.avg, `${m.progress}%`]] as const).map(([label, value], i) => (
                  <div key={label} className="leading-snug">
                    <span className={`num block font-semibold ${i === 1 && m.overdue ? "text-danger" : ""}`}>{value}</span>
                    <span className="text-sm text-muted">{label}</span>
                  </div>
                ))}
                <div className="col-span-3 md:col-span-1">
                  <ReportStrip reports={m.reports} name={m.name} today={today} t={t} f={f} />
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section>
        <h2 className="mb-3 text-lg font-semibold">{t.dashboard.attention}</h2>
        {attention.length ? <TaskList tasks={attention} i18n={i18n} showAssignee={staff} /> : <Empty>{stats.total ? t.dashboard.attentionEmpty : t.dashboard.empty}</Empty>}
      </section>
    </>
  );
}

/** One cell per working day: filled when the report was approved, hollow when it was not. */
function ReportStrip({ reports, name, today, t, f }: { reports: DashboardData["members"][number]["reports"]; name: string; today: string } & Pick<Awaited<ReturnType<typeof getI18n>>, "t" | "f">) {
  return (
    <div>
      <ol className="flex gap-1" aria-label={`${t.dashboard.reports}: ${name}`}>
        {reports.map((r) => {
          const state = r.id ? t.dashboard.filed : !r.expected ? t.dashboard.before : r.date === today ? t.dashboard.pending : t.dashboard.missing;
          const label = `${f.day(r.date)}: ${state}`;
          const look = "block size-5 rounded";
          return (
            <li key={r.date} title={label}>
              {r.id ? (
                <Link href={`/reports/${r.id}`} aria-label={label} className={`${look} bg-brand hover:brightness-125`} />
              ) : (
                <span role="img" aria-label={label} className={`${look} ${!r.expected ? "bg-sunken" : r.date === today ? "border-2 border-dashed border-now" : "border-2 border-danger/60"}`} />
              )}
            </li>
          );
        })}
      </ol>
      <p className="mt-1 text-sm text-muted">{t.dashboard.reports}</p>
    </div>
  );
}
