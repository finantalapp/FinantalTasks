import "server-only";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import type { Database } from "@/lib/database.types";
import { db } from "@/lib/supabase/server";

export type Role = Database["public"]["Enums"]["user_role"];
export type Member = Database["public"]["Tables"]["profiles"]["Row"];

/** Profile of the signed-in user, read fresh on each request; null when signed out. */
export const getMember = cache(async (): Promise<Member | null> => {
  const supabase = await db();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) return null;
  const { data: member } = await supabase.from("profiles").select().eq("id", data.claims.sub).maybeSingle();
  return member;
});

/** Call first in every page and server action. Passing roles limits it to them. */
export async function requireMember(...roles: Role[]): Promise<Member> {
  const member = await getMember();
  if (!member) redirect("/login");
  if (!member.is_active) redirect("/login?error=inactive");
  if (member.must_change_password) redirect("/new-password");
  if (roles.length && !roles.includes(member.role)) notFound();
  return member;
}

export const isStaff = (m: { role: Role }) => m.role !== "developer";

/** Mirrors tasks_guard(): staff edit any task, developers the ones they started and proposals returned to them. */
export const canEditTask = (me: Member, task: Pick<Database["public"]["Tables"]["tasks"]["Row"], "origin" | "approval" | "assignee_id" | "assigner_id">) =>
  isStaff(me) || (task.assignee_id === me.id && (task.approval === "changes_requested" || (task.origin === "self" && task.assigner_id === me.id)));
