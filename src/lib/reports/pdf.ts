import path from "node:path";
import PDFDocument from "pdfkit";
import { fill } from "@/lib/i18n";
import { isRtl, visualRuns } from "./bidi";
import { change, noteGroups, type ReportContext, type Snapshot } from "./snapshot";

const ink = "#10201F", muted = "#566866", brand = "#0E5A5A", rule = "#D3DEDC", danger = "#B3352B", good = "#0A7F62";
const fonts = path.join(process.cwd(), "src/assets/fonts");
type Style = { size?: number; bold?: boolean; color?: string };

export async function reportsToPdf(reports: Snapshot[], { t, f, rtl }: ReportContext): Promise<Buffer> {
  const doc = new PDFDocument({ size: "A4", margin: 48, bufferPages: true, autoFirstPage: false, info: { Title: t.reports.title, Author: "Finantal Tasks" } });
  const chunks: Buffer[] = [];
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on("data", (c: Buffer) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });
  doc.registerFont("regular", path.join(fonts, "IBMPlexSansArabic-Regular.ttf"));
  doc.registerFont("bold", path.join(fonts, "IBMPlexSansArabic-SemiBold.ttf"));

  const left = 48, width = 595.28 - 96, bottom = 841.89 - 64;
  let y = 48;

  const apply = ({ size = 10.5, bold, color = ink }: Style) => doc.font(bold ? "bold" : "regular").fontSize(size).fillColor(color);
  // Passing features makes pdfkit shape the run as a whole, which Arabic joining needs.
  const shaping = { features: ["kern"] as PDFKit.Mixins.OpenTypeFeatures[], lineBreak: false };
  const measure = (s: string) => visualRuns(s, isRtl(s, rtl)).reduce((w, r) => w + doc.widthOfString(r.text, shaping), 0);

  function wrap(text: string, max: number) {
    const lines: { text: string; rtl: boolean }[] = [];
    for (const paragraph of text.split("\n")) {
      const direction = isRtl(paragraph, rtl);
      const push = (line: string) => lines.push({ text: line, rtl: direction });
      let current = "";
      for (const word of paragraph.split(/\s+/)) {
        const next = current ? `${current} ${word}` : word;
        if (measure(next) <= max) { current = next; continue; }
        if (current) push(current);
        current = word;
        while (measure(current) > max) { // a single word longer than the line, such as a URL
          let n = current.length - 1;
          while (n > 1 && measure(current.slice(0, n)) > max) n--;
          push(current.slice(0, n));
          current = current.slice(n);
        }
      }
      push(current);
    }
    return lines;
  }

  function drawLine({ text, rtl: direction }: { text: string; rtl: boolean }, x: number, top: number, w: number, center = false) {
    const free = w - measure(text);
    let at = x + (center ? free / 2 : rtl ? free : 0);
    for (const r of visualRuns(text, direction)) {
      doc.text(r.text, at, top, shaping);
      at += doc.widthOfString(r.text, shaping);
    }
  }

  const heightOf = (text: string, w: number, s: Style) => { apply(s); return wrap(text, w).length * (s.size ?? 10.5) * 1.6; };
  const room = (h: number) => { if (y + h > bottom) { doc.addPage(); y = 48; } };

  function block(text: string, s: Style, { x = left, w = width, after = 4 } = {}) {
    apply(s);
    const step = (s.size ?? 10.5) * 1.6;
    for (const l of wrap(text, w)) { room(step); apply(s); drawLine(l, x, y, w); y += step; }
    y += after;
  }
  const heading = (text: string) => { room(60); y += 12; block(text, { size: 13, bold: true, color: brand }, { after: 4 }); };

  const shares = [0.48, 0.14, 0.2, 0.18];
  const cols = shares.map((s, i) => {
    const start = shares.slice(0, i).reduce((a, b) => a + b, 0) * width;
    return { x: rtl ? left + width - start - s * width : left + start, w: s * width - 10 };
  });
  const small = { size: 9, color: muted };
  function row(cells: { text: string; style: Style; note?: string }[]) {
    const h = Math.max(...cells.map((c, i) => heightOf(c.text, cols[i].w, c.style) + (c.note ? heightOf(c.note, cols[i].w, small) : 0))) + 10;
    room(h);
    cells.forEach((c, i) => {
      apply(c.style);
      wrap(c.text, cols[i].w).forEach((l, n) => drawLine(l, cols[i].x + (rtl ? 10 : 0), y + 5 + n * (c.style.size ?? 10.5) * 1.6, cols[i].w));
      if (!c.note) return;
      const top = y + 5 + heightOf(c.text, cols[i].w, c.style);
      apply(small);
      drawLine({ text: c.note, rtl }, cols[i].x + (rtl ? 10 : 0), top, cols[i].w);
    });
    y += h;
    doc.moveTo(left, y).lineTo(left + width, y).lineWidth(0.6).strokeColor(rule).stroke();
  }

  for (const s of reports) {
    doc.addPage();
    y = 48;
    doc.rect(0, 0, 595.28, 6).fill(brand);
    block(t.reports.title, { size: 20, bold: true, color: brand }, { after: 2 });
    block([s.author.name, s.author.job_title].filter(Boolean).join(" · "), { size: 13, bold: true }, { after: 0 });
    block(f.longDay(s.date), { color: muted }, { after: 6 });
    if (s.summary) { heading(t.reports.summary); block(s.summary, {}); }
    heading(t.reports.tasks);
    if (s.tasks.length) {
      row([t.reports.tasks, t.tasks.status, t.tasks.progress, t.tasks.due].map((text) => ({ text, style: { size: 9.5, bold: true, color: muted } })));
      for (const task of s.tasks)
        row([
          { text: task.title, style: {}, note: task.origin && t.origin[task.origin] },
          { text: t.status[task.status], style: {} },
          { text: `${task.progress}%${change(task) ? `\n${fill(t.reports.change, { n: change(task) })}` : ""}`, style: { bold: true, color: change(task) ? good : ink } },
          { text: `${f.day(task.due_on)}${task.overdue ? `\n${t.reports.overdue}` : ""}`, style: { color: task.overdue ? danger : ink } },
        ]);
    } else block(t.reports.tasksEmpty, { color: muted });
    for (const g of noteGroups(s, t)) {
      heading(g.title);
      for (const n of g.items) {
        room(18);
        doc.circle(rtl ? left + width - 3 : left + 3, y + 9, 1.8).fill(g.kind === "note" ? muted : danger);
        const area = { x: rtl ? left : left + 14, w: width - 14 };
        block(n.body, {}, { ...area, after: 0 });
        const meta = [n.task_title, n.resolved && n.kind !== "note" ? t.reports.resolved : null].filter(Boolean).join(" · ");
        if (meta) block(meta, { size: 9, color: muted }, { ...area, after: 0 });
        y += 5;
      }
    }
  }

  const pages = doc.bufferedPageRange().count;
  for (let i = 0; i < pages; i++) {
    doc.switchToPage(i);
    doc.page.margins.bottom = 0; // allows text inside the bottom margin without a new page
    apply({ size: 8.5, color: muted });
    drawLine({ text: `Finantal Tasks · ${i + 1} / ${pages}`, rtl: false }, left, 841.89 - 40, width, true);
  }
  doc.end();
  return done;
}
