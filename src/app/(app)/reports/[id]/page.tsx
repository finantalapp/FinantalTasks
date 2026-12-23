import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CopyButton } from "@/components/form";
import { ReportView } from "@/components/report-view";
import { button, PageHeader } from "@/components/ui";
import { requireMember } from "@/lib/auth";
import { isId } from "@/lib/forms";
import { fill } from "@/lib/i18n";
import { getI18n } from "@/lib/i18n/server";
import { reportText, type Snapshot } from "@/lib/reports/snapshot";
import { db } from "@/lib/supabase/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).t.reports.title };
}

export default async function ReportPage({ params }: PageProps<"/reports/[id]">) {
  await requireMember();
  const { id } = await params;
  if (!isId(id)) notFound();
  const { t, f, locale } = await getI18n();
  const { data } = await (await db()).from("daily_reports").select("snapshot, approved_at").eq("id", id).eq("status", "approved").maybeSingle();
  if (!data) notFound();
  const report = data.snapshot as unknown as Snapshot;
  return (
    <>
      <PageHeader title={report.author.name} note={f.longDay(report.date)}>
        <CopyButton text={reportText(report, { t, f, rtl: locale === "ar" })} label={t.reports.copy} />
        <a href={`/reports/export?format=docx&id=${id}`} className={button("quiet")}>{t.reports.exportWord}</a>
        <a href={`/reports/export?format=pdf&id=${id}`} className={button()}>{t.reports.exportPdf}</a>
      </PageHeader>
      <ReportView report={report} />
      <p className="mt-3 text-sm text-muted">{fill(t.reports.approvedAt, { date: f.time(data.approved_at!) })}</p>
    </>
  );
}
