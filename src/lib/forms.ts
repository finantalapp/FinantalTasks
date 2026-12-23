import type { Database } from "@/lib/database.types";

type Enums = Database["public"]["Enums"];
export const statuses = ["not_started", "in_progress", "paused", "completed"] as const satisfies readonly Enums["task_status"][];
export const priorities = ["urgent", "high", "medium", "low"] as const satisfies readonly Enums["task_priority"][];
export const kinds = ["note", "blocker", "support"] as const satisfies readonly Enums["note_kind"][];
export const origins = ["assigned", "available", "self", "proposed"] as const satisfies readonly Enums["task_origin"][];
/** The kinds of task each side may create; the database enforces the same split. */
export const staffOrigins = ["assigned", "available"] as const;
export const developerOrigins = ["self", "proposed"] as const;
export const decisions = ["approved", "changes_requested", "rejected"] as const satisfies readonly Enums["approval_status"][];
export const approvals = ["pending", ...decisions] as const;
export const roles = ["developer", "supervisor", "admin"] as const satisfies readonly Enums["user_role"][];

export const text = (form: FormData, name: string) => {
  const v = form.get(name);
  return typeof v === "string" ? v.trim() : "";
};
export const pick = <T extends string>(list: readonly T[], v: unknown): T | undefined => list.find((x) => x === v);
export const isId = (v: unknown): v is string =>
  typeof v === "string" && /^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(v);

export type Search = Promise<Record<string, string | string[] | undefined>>;
export const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
export const pageOf = (v: string | string[] | undefined) => Math.min(10_000, Math.max(1, Math.trunc(Number(one(v))) || 1));

/** Same rule as supabase/config.jsonc, checked early for a clear message. */
export const strongPassword = (p: string) => p.length >= 10 && p.length <= 72 && /[a-z]/i.test(p) && /\d/.test(p);
