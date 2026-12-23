import Link from "next/link";
import { redirect } from "next/navigation";
import { submitReport } from "@/actions/reports";
import { Form } from "@/components/form";
import { ReportView } from "@/components/report-view";
import { button, Field, PageHeader } from "@/components/ui";
import { requireMember } from "@/lib/auth";
import { addDays } from "@/lib/dates";
import { one, type Search } from "@/lib/forms";
import { getI18n } from "@/lib/i18n/server";
import { must } from "@/lib/queries";
import type { Snapshot } from "@/lib/reports/snapshot";
import { db } from "@/lib/supabase/server";

export default async function ComposePage({ searchParams }: { searchParams: Search }) {
  const me = await requireMember("developer");
  const { t, f, today } = await getI18n();
  const yesterday = addDays(today, -1);
  const date = one((await searchParams).date) === yesterday ? yesterday : today;
  const supabase = await db();
  const { data: existing } = await supabase.from("daily_reports").select("id, status").eq("author_id", me.id).eq("report_date", date).maybeSingle();
  if (existing?.status === "approved") redirect(`/reports/${existing.id}`);
  const preview = must(await supabase.rpc("report_preview", { p_date: date })) as unknown as Snapshot;

  return (
    <>
      <PageHeader title={date === today ? t.reports.today : t.reports.yesterday} note={f.longDay(date)}>
        <Link href="/my-tasks" className={button("quiet")}>{t.nav.myTasks}</Link>
        <Link href="/notes" className={button("quiet")}>{t.notes.new}</Link>
      </PageHeader>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="min-w-0">
          <p className="mb-3 text-muted">{t.reports.composeIntro}</p>
          <ReportView report={preview} showSummary={false} />
        </div>
        <Form
          action={submitReport} submit={t.reports.approve} intent="approve" confirm={t.reports.confirm}
          secondary={[{ label: t.reports.saveDraft, intent: "draft" }]} success={t.reports.draftSaved}
          className="panel space-y-4 p-5 lg:sticky lg:top-6"
        >
          <input type="hidden" name="date" value={date} />
          <Field label={t.reports.summary} optional={t.common.optional} hint={t.reports.summaryHint}>
            <textarea className="field" name="summary" rows={6} maxLength={3000} defaultValue={preview.summary} dir="auto" />
          </Field>
        </Form>
      </div>
    </>
  );
}
