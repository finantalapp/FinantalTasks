import { describe, expect, it } from "vitest";
import { addDays, dayIn, daysBetween, isDay, isOverdue, pace } from "@/lib/dates";
import { formats } from "@/lib/i18n";
import { ar } from "@/lib/i18n/ar";
import { en } from "@/lib/i18n/en";

describe("dates", () => {
  it("uses the team's time zone for the current day", () => {
    const at = new Date("2026-03-04T22:30:00Z");
    expect(dayIn("Asia/Riyadh", at)).toBe("2026-03-05");
    expect(dayIn("UTC", at)).toBe("2026-03-04");
  });
  it("adds and subtracts across months", () => {
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(daysBetween("2026-02-27", "2026-03-02")).toBe(3);
  });
  it("rejects impossible dates", () => {
    expect(isDay("2026-02-30")).toBe(false);
    expect(isDay("2026-2-3")).toBe(false);
    expect(isDay("2026-02-28")).toBe(true);
  });
});

describe("pace", () => {
  const task = { received_on: "2026-03-01", due_on: "2026-03-10", progress: 20, status: "in_progress" };
  it("compares progress with elapsed time", () => {
    expect(pace(task, "2026-03-06")).toEqual({ elapsed: 50, gap: -30, behind: true });
    expect(pace({ ...task, progress: 60 }, "2026-03-06")).toMatchObject({ gap: 10, behind: false });
  });
  it("stays within the schedule and ignores finished or undated work", () => {
    expect(pace(task, "2026-05-01")!.elapsed).toBe(100);
    expect(pace(task, "2026-01-01")!.elapsed).toBe(0);
    expect(pace({ ...task, due_on: null }, "2026-03-06")).toBeNull();
    expect(pace({ ...task, status: "completed" }, "2026-03-06")).toBeNull();
  });
  it("is overdue only after the due day", () => {
    expect(isOverdue(task, "2026-03-10")).toBe(false);
    expect(isOverdue(task, "2026-03-11")).toBe(true);
  });
});

it("both languages use the same placeholders", () => {
  const walk = (a: unknown, b: unknown, at = ""): void => {
    if (typeof a === "string") {
      const vars = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();
      if (!at.startsWith(".unit.")) expect(vars(b as string), at).toEqual(vars(a)); // Arabic spells out one and two
    } else for (const k of Object.keys(a as object)) walk((a as never)[k], (b as never)[k], `${at}.${k}`);
  };
  walk(ar, en);
});

it("counts in correct Arabic", () => {
  const { count } = formats("ar", "UTC");
  expect([0, 1, 2, 3, 11, 100].map((n) => count("task", n))).toEqual(["لا مهام", "مهمة واحدة", "مهمتان", "3 مهام", "11 مهمة", "100 مهمة"]);
  expect([2, 5, 12].map((n) => count("day", n))).toEqual(["يومين", "5 أيام", "12 يومًا"]);
});
