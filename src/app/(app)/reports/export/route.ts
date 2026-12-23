import type { NextRequest } from "next/server";
import { requireMember } from "@/lib/auth";
import { isId } from "@/lib/forms";
import { getI18n } from "@/lib/i18n/server";
import { reportsToDocx } from "@/lib/reports/docx";
import { reportFilters } from "@/lib/reports/filters";
import { reportsToPdf } from "@/lib/reports/pdf";
import type { Snapshot } from "@/lib/reports/snapshot";
import { db } from "@/lib/supabase/server";

const limit = 100;

/** One report (id) or everything matching the archive filters, as a single file. RLS limits what is found. */
export async function GET(request: NextRequest) {
  await requireMember();
  const params = request.nextUrl.searchParams;
  const { t, f, locale } = await getI18n();
  const word = params.get("format") === "docx";

  let query = (await db()).from("daily_reports").select("report_date, snapshot").eq("status", "approved");
  if (params.has("id")) {
    const id = params.get("id");
    if (!isId(id)) return new Response(t.errors.invalid, { status: 400 });
    query = query.eq("id", id);
  } else {
    const filters = reportFilters((n) => params.get(n));
    if (filters.author) query = query.eq("author_id", filters.author);
    if (filters.from) query = query.gte("report_date", filters.from);
    if (filters.to) query = query.lte("report_date", filters.to);
  }
  const { data, error } = await query.order("report_date", { ascending: false }).order("approved_at", { ascending: false }).limit(limit);
  if (error) return new Response(t.errors.generic, { status: 500 });
  if (!data.length) return new Response(t.errors.export_empty, { status: 404 });

  const reports = data.map((r) => r.snapshot as unknown as Snapshot);
  const context = { t, f, rtl: locale === "ar" };
  const body = word ? await reportsToDocx(reports, context) : await reportsToPdf(reports, context);
  const span = [...new Set([data.at(-1)!.report_date, data[0].report_date])].join("_");
  const who = new Set(reports.map((r) => r.author.id)).size === 1 ? `-${reports[0].author.name.replace(/[^\p{L}\p{N}]+/gu, "-")}` : "";
  const extension = word ? "docx" : "pdf";
  return new Response(new Uint8Array(body), {
    headers: {
      "Content-Type": word ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document" : "application/pdf",
      "Content-Disposition": `attachment; filename="report-${span}.${extension}"; filename*=UTF-8''${encodeURIComponent(`report-${span}${who}.${extension}`)}`,
      "Cache-Control": "private, no-store",
    },
  });
}
