import {
  AlignmentType, BorderStyle, Document, Footer, HeadingLevel, Packer, PageNumber, Paragraph, ShadingType, Table, TableCell, TableRow, TextRun, WidthType,
} from "docx";
import { fill } from "@/lib/i18n";
import { isRtl } from "./bidi";
import { change, noteGroups, type ReportContext, type Snapshot } from "./snapshot";

const line = { style: BorderStyle.SINGLE, size: 4, color: "D3DEDC" };
const nothing = { style: BorderStyle.NONE, size: 0, color: "auto" };
const widths = [4700, 1500, 1500, 1938]; // twentieths of a point; sums to A4 minus margins

export async function reportsToDocx(reports: Snapshot[], { t, f, rtl }: ReportContext): Promise<Buffer> {
  // Direction follows the text itself; alignment always follows the document.
  const run = (text: string, o: { bold?: boolean; size?: number; color?: string } = {}) =>
    new TextRun({ text, rightToLeft: isRtl(text, rtl), boldComplexScript: o.bold, sizeComplexScript: o.size, ...o });
  const para = (children: TextRun[], o: { before?: number; after?: number; bullet?: boolean; direction?: boolean } = {}) =>
    new Paragraph({
      children, bidirectional: o.direction ?? rtl, alignment: (o.direction ?? rtl) === rtl ? AlignmentType.START : AlignmentType.END,
      spacing: { before: o.before ?? 0, after: o.after ?? 80 }, bullet: o.bullet ? { level: 0 } : undefined,
    });
  const heading = (text: string) =>
    new Paragraph({ heading: HeadingLevel.HEADING_2, bidirectional: rtl, spacing: { before: 280, after: 100 }, children: [run(text, { bold: true, size: 26, color: "0E5A5A" })] });
  const cell = (children: Paragraph[], i: number, head = false) =>
    new TableCell({
      children, width: { size: widths[i], type: WidthType.DXA }, margins: { top: 80, bottom: 80, left: 100, right: 100 },
      shading: head ? { type: ShadingType.CLEAR, fill: "E8F0EF", color: "auto" } : undefined,
    });

  const table = (s: Snapshot) =>
    new Table({
      visuallyRightToLeft: rtl, columnWidths: widths, width: { size: widths.reduce((a, b) => a + b), type: WidthType.DXA },
      borders: { top: line, bottom: line, insideHorizontal: line, left: nothing, right: nothing, insideVertical: nothing },
      rows: [
        new TableRow({
          tableHeader: true,
          children: [t.reports.tasks, t.tasks.status, t.tasks.progress, t.tasks.due].map((h, i) => cell([para([run(h, { bold: true })], { after: 0 })], i, true)),
        }),
        ...s.tasks.map((task) =>
          new TableRow({
            cantSplit: true,
            children: [
              cell([
                para([run(task.title)], { after: 0, direction: isRtl(task.title, rtl) }),
                // Reports archived before task types existed carry none.
                ...(task.origin ? [para([run(t.origin[task.origin], { size: 18, color: "566866" })], { after: 0 })] : []),
              ], 0),
              cell([para([run(t.status[task.status])], { after: 0 })], 1),
              cell([para([run(`${task.progress}%`, { bold: true }), ...(change(task) ? [run(`  ${fill(t.reports.change, { n: change(task) })}`, { size: 18, color: "0A7F62" })] : [])], { after: 0 })], 2),
              cell([para([run(f.day(task.due_on)), ...(task.overdue ? [run(`  ${t.reports.overdue}`, { bold: true, color: "B3352B" })] : [])], { after: 0 })], 3),
            ],
          })),
      ],
    });

  const document = new Document({
    creator: "Finantal Tasks",
    title: t.reports.title,
    styles: { default: { document: { run: { font: "Arial", size: 22 } } } },
    sections: reports.map((s) => ({
      properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1134, bottom: 1134, left: 1134, right: 1134 } } },
      footers: {
        default: new Footer({
          children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ size: 16, color: "667775", children: ["Finantal Tasks  ·  ", PageNumber.CURRENT] })] })],
        }),
      },
      children: [
        new Paragraph({ heading: HeadingLevel.HEADING_1, bidirectional: rtl, spacing: { after: 60 }, children: [run(t.reports.title, { bold: true, size: 36, color: "0E5A5A" })] }),
        para([run(s.author.name, { bold: true, size: 26 }), ...(s.author.job_title ? [run(`  ·  ${s.author.job_title}`, { color: "566866" })] : [])], { after: 40 }),
        para([run(f.longDay(s.date), { color: "566866" })], { after: 200 }),
        ...(s.summary ? [heading(t.reports.summary), ...s.summary.split("\n").map((l) => para([run(l)], { direction: isRtl(l, rtl) }))] : []),
        heading(t.reports.tasks),
        s.tasks.length ? table(s) : para([run(t.reports.tasksEmpty)]),
        ...noteGroups(s, t).flatMap((g) => [
          heading(g.title),
          ...g.items.map((n) =>
            para([run(n.body), ...(n.task_title ? [run(`  (${n.task_title})`, { color: "566866" })] : []), ...(n.resolved && n.kind !== "note" ? [run(`  ${t.reports.resolved}`, { bold: true, color: "0A7F62" })] : [])], { bullet: true, direction: isRtl(n.body, rtl) })),
        ]),
      ],
    })),
  });
  return Packer.toBuffer(document);
}
