import "server-only";
import { db } from "@/lib/supabase/server";

export const taskColumns =
  "id, number, title, status, progress, priority, received_on, due_on, completed_at, origin, approval, assignee_id, assignee:profiles!tasks_assignee_id_fkey(full_name), assigner:profiles!tasks_assigner_id_fkey(full_name)" as const;

/** Tasks on which work may go ahead: everything except proposals still waiting, returned or rejected. */
export const workable = ["not_required", "approved"] as const;

export const noteColumns =
  "id, kind, body, is_resolved, created_at, author_id, author:profiles!notes_author_id_fkey(full_name), resolver:profiles!notes_resolved_by_fkey(full_name), task:tasks(id, number, title)" as const;

/** Throws so that the error page is shown instead of a misleading empty list. */
export function must<T>({ data, error }: { data: T; error: { message: string } | null }): NonNullable<T> {
  if (error || data === null || data === undefined) throw new Error(error?.message ?? "No data");
  return data;
}

export async function activeMembers() {
  return must(await (await db()).from("profiles").select("id, full_name, role").eq("is_active", true).order("full_name"));
}

export type DashboardData = {
  total: number; not_started: number; in_progress: number; paused: number; completed: number; overdue: number;
  open_progress: number; open_support: number; open_blockers: number; today: string;
  members: {
    id: string; name: string; open: number; overdue: number; completed: number; progress: number;
    reports: { date: string; id: string | null; expected: boolean }[];
  }[];
};
