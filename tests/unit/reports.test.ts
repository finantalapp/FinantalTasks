import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { dictionaries, formats, type Locale } from "@/lib/i18n";
import { visualRuns } from "@/lib/reports/bidi";
import { reportsToDocx } from "@/lib/reports/docx";
import { reportsToPdf } from "@/lib/reports/pdf";
import { reportText, type ReportContext, type Snapshot } from "@/lib/reports/snapshot";

const context = (l: Locale): ReportContext => ({ t: dictionaries[l], f: formats(l, "Asia/Riyadh"), rtl: l === "ar" });
const report: Snapshot = {
  version: 1, date: "2026-03-04", author: { id: "x", name: "أحمد الشمري", job_title: "مطور واجهات" },
  summary: "أنهيت ربط API الخاص بالفواتير (الإصدار 2.1)، وبدأت اختبار RTL.\nالخطوة التالية: المراجعة.",
  tasks: [
    { number: 12, title: "إعادة تصميم شاشة كشف الحساب مع دعم CSV وعرض الرصيد التراكمي بجوار كل حركة", origin: "available", status: "in_progress", priority: "high", progress: 65, progress_before: 45, received_on: "2026-03-01", due_on: "2026-03-02", overdue: true },
    { number: 13, title: "Fix RTL alignment in invoice table", status: "completed", priority: "low", progress: 100, progress_before: 100, received_on: "2026-03-01", due_on: null, overdue: false },
  ],
  notes: [
    { kind: "blocker", body: "العمل متوقف حتى يرد مزود الخدمة.", task_number: 12, task_title: "إعادة تصميم شاشة كشف الحساب", resolved: false, created_at: "2026-03-04T08:00:00Z" },
    { kind: "support", body: "أحتاج صلاحية على Vercel.", task_number: null, task_title: null, resolved: true, created_at: "2026-03-04T08:00:00Z" },
  ],
};

describe("bidi", () => {
  it("orders mixed Arabic and Latin text for drawing", () => {
    expect(visualRuns("ربط API الآن", true).map((r) => r.text.trim())).toEqual(["الآن", "API", "ربط"]);
    expect(visualRuns("plain", false)).toEqual([{ text: "plain", rtl: false }]);
  });
});

describe.each(["ar", "en"] as const)("exports (%s)", (locale) => {
  it("produces a PDF with one page per short report", async () => {
    const pdf = await reportsToPdf([report, report], context(locale));
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(pdf.toString("latin1").match(/\/Type \/Page\b/g)).toHaveLength(2);
    if (process.env.EXPORT_DIR) writeFileSync(`${process.env.EXPORT_DIR}/${locale}.pdf`, pdf);
  });
  it("produces a Word file", async () => {
    const docx = await reportsToDocx([report], context(locale));
    expect(docx.subarray(0, 2).toString()).toBe("PK");
    const file = join(mkdtempSync(join(tmpdir(), "report-")), "report.docx");
    writeFileSync(file, docx);
    const xml = execFileSync("unzip", ["-p", file, "word/document.xml"]).toString();
    // One of the two tasks predates task types and must not show one.
    expect(xml.split(`>${dictionaries[locale].origin.available}<`)).toHaveLength(2);
    if (process.env.EXPORT_DIR) writeFileSync(`${process.env.EXPORT_DIR}/${locale}.docx`, docx);
  });
  it("splits long content over pages without failing", async () => {
    const long = { ...report, summary: "كلمة ".repeat(600), tasks: Array(60).fill(report.tasks[0]) };
    expect((await reportsToPdf([long], context(locale))).toString("latin1").match(/\/Type \/Page\b/g)!.length).toBeGreaterThan(2);
  });
});

it("writes a chat summary", () => {
  const text = reportText(report, context("ar"));
  expect(text).toContain("65% (\u200e+20%\u200e اليوم)");
  expect(text).toContain("العمل متوقف");
});
