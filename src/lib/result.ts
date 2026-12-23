import type { ErrorKey } from "@/lib/i18n";

/** What every form action returns. `password` is set only when a temporary one was issued. */
export type Result = { ok: true; password?: string } | { ok: false; error: ErrorKey } | null;
export const ok = { ok: true } as const;
export const fail = (error: ErrorKey) => ({ ok: false, error }) as const;

const known: ErrorKey[] = ["inactive_assignee", "last_admin", "report_already_approved", "report_date_closed", "invalid_timezone",
  "already_claimed", "already_reviewed", "reason_required", "task_not_approved", "release_started"];

/** Maps a database or auth error to a message the user can act on. */
export function failFrom(e: { message: string; code?: string }) {
  const match = known.find((k) => e.message === k);
  if (match) return fail(match);
  if (e.code === "42501") return fail("forbidden");
  if (e.code === "email_exists") return fail("email_exists");
  if (e.code === "weak_password") return fail("weak_password");
  if (e.code === "same_password") return fail("same_password");
  if (e.code === "over_request_rate_limit") return fail("rate");
  if (e.message.includes("tasks_unapproved_not_started")) return fail("task_not_approved");
  if (e.message.includes("tasks_unclaimed_not_started")) return fail("release_started");
  if (e.code === "23514") return fail(e.message.includes("tasks_due_after_received") ? "dates" : "invalid");
  console.error("Unexpected data error:", e.code, e.message);
  return fail("generic");
}
