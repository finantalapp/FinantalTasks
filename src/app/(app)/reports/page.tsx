import type { Metadata } from "next";
import Link from "next/link";
import { Filters } from "@/components/filters";
import { pageHref, Pager } from "@/components/task-list";
import { button, Empty, Field, PageHeader, Select } from "@/components/ui";
import { isStaff, requireMember } from "@/lib/auth";
import { addDays, daysBetween } from "@/lib/dates";
import { pageOf, type Search } from "@/lib/forms";
import { getI18n } from "@/lib/i18n/server";
import { must } from "@/lib/queries";
import { reportFilters } from "@/lib/reports/filters";
import type { Snapshot } from "@/lib/reports/snapshot";
import { db } from "@/lib/supabase/server";

const size = 30;

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).t.nav.reports };
}

export default async function ReportsPage({ searchParams }: { searchParams: Search }) {
  const me = await requireMember();
  const staff = isStaff(me);
  const { t, f, today, settings } = await getI18n();
  const params = await searchParams;
  const filters = reportFilters((n) => params[n]);
  const page = pageOf(params.page);
  const supabase = await db();

  let query = supabase.from("daily_reports").select("id, report_date, snapshot", { count: "exact" }).eq("status", "approved");
  if (filters.author) query = query.eq("author_id", filters.author);
  if (filters.from) query = query.gte("report_date", filters.from);
  if (filters.to) query = query.lte("report_date", filters.to);
  const [{ data, count, error }, people, recent] = await Promise.all([
    query.order("report_date", { ascending: false }).order("approved_at", { ascending: false }).range((page - 1) * size, page * size - 1),
    // Former developers stay in the filter so their archive remains reachable.
    staff ? supabase.from("profiles").select("id, full_name, role, is_active").order("full_name").then(must) : [],
    supabase.from("daily_reports").select("author_id, report_date").eq("status", "approved").gte("report_date", addDays(today, -1)).then(must),
  ]);
  if (error && error.code !== "PGRST103") throw new Error(error.message);

  const days = Map.groupBy(data ?? [], (r) => r.report_date);
  const workday = settings.work_days.includes(((daysBetween("2023-01-01", today) % 7) + 7) % 7); // 2023-01-01 was a Sunday
  const missing = workday ? people.filter((p) => p.role === "developer" && p.is_active && !recent.some((r) => r.author_id === p.id && r.report_date === today)) : [];
  const own = (day: string) => recent.some((r) => r.author_id === me.id && r.report_date === day);
  const exportHref = (format: string) => `/reports/export?${new URLSearchParams({ ...Object.fromEntries(Object.entries(filters).filter(([, v]) => v)), format })}`;
  const filtered = filters.author || filters.from || filters.to;

  return (
    <>
      <PageHeader title={t.nav.reports} note={f.count("report", count ?? 0)}>
        {me.role === "developer" && !own(addDays(today, -1)) && <Link href={`/reports/compose?date=${addDays(today, -1)}`} className={button("quiet")}>{t.reports.yesterday}</Link>}
        {me.role === "developer" && !own(today) && <Link href="/reports/compose" className={button()}>{t.reports.today}</Link>}
      </PageHeader>
      {missing.length > 0 && !filtered && (
        <p className="mb-5 rounded-xl border border-dashed border-now px-4 py-3"><span className="text-muted">{t.reports.missingToday}:</span> <span className="font-semibold">{missing.map((p) => p.full_name).join(" · ")}</span></p>
      )}
      <Filters action="/reports" key={JSON.stringify(params)}>
        {staff && (
          <Field label={t.reports.employee}>
            <Select name="author" defaultValue={filters.author}>
              <option value="">{t.common.all}</option>
              {people.filter((p) => p.role === "developer" || p.id === filters.author || !p.is_active).map((p) => <option key={p.id} value={p.id}>{p.full_name}</option>)}
            </Select>
          </Field>
        )}
        <Field label={t.common.from}><input className="field" type="date" name="from" defaultValue={filters.from} max={today} /></Field>
        <Field label={t.common.to}><input className="field" type="date" name="to" defaultValue={filters.to} max={today} /></Field>
        {filtered && <Link href="/reports" className={button("plain")}>{t.common.clear}</Link>}
        {!!count && (
          <div className="col-span-2 flex items-center gap-2 sm:ms-auto">
            <span className="text-sm text-muted">{t.reports.exportHint}</span>
            <a href={exportHref("pdf")} className={button("quiet", "sm")}>PDF</a>
            <a href={exportHref("docx")} className={button("quiet", "sm")}>Word</a>
          </div>
        )}
      </Filters>

      {!data?.length && <Empty>{t.reports.empty}</Empty>}
      <div className="space-y-6">
        {[...days].map(([day, reports]) => (
          <section key={day}>
            <h2 className="mb-2 font-semibold">{f.longDay(day)}</h2>
            <ul className="panel divide-y divide-line">
              {reports.map((r) => {
                const s = r.snapshot as unknown as Snapshot;
                const n = (kind: string) => s.notes.filter((x) => x.kind === kind).length;
                return (
                  <li key={r.id} className="relative px-5 py-3 first:rounded-t-xl last:rounded-b-xl hover:bg-brand-soft/40">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                      <Link href={`/reports/${r.id}`} className="font-semibold after:absolute after:inset-0">{s.author.name}</Link>
                      <span className="flex gap-3 text-sm text-muted">
                        <span>{f.count("task", s.tasks.length)}</span>
                        {n("blocker") > 0 && <span className="text-danger">{f.count("blocker", n("blocker"))}</span>}
                        {n("support") > 0 && <span className="text-danger">{f.count("support", n("support"))}</span>}
                      </span>
                    </div>
                    {s.summary && <p dir="auto" className="line-clamp-2 text-muted">{s.summary}</p>}
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
      <Pager page={page} total={count ?? 0} size={size} t={t} href={pageHref("/reports", filters)} />
    </>
  );
}
