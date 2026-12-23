"use server";
import { randomInt } from "node:crypto";
import { revalidatePath } from "next/cache";
import { requireMember } from "@/lib/auth";
import { isId, pick, roles, text } from "@/lib/forms";
import { fail, failFrom, ok, type Result } from "@/lib/result";
import { adminDb } from "@/lib/supabase/admin";
import { db } from "@/lib/supabase/server";

/** Readable, unambiguous characters; always holds letters and digits. */
function temporaryPassword() {
  const letters = "abcdefghjkmnpqrstuvwxyz";
  const take = (set: string, n: number) => Array.from({ length: n }, () => set[randomInt(set.length)]).join("");
  return `${take(letters, 5)}-${take("23456789", 4)}-${take(letters, 5)}`;
}

function profileFields(form: FormData) {
  return { full_name: text(form, "full_name"), job_title: text(form, "job_title").slice(0, 80), role: pick(roles, form.get("role")) };
}

export async function createMember(_: Result, form: FormData): Promise<Result> {
  await requireMember("admin");
  const { role, ...names } = profileFields(form);
  const email = text(form, "email").toLowerCase();
  if (names.full_name.length < 2 || names.full_name.length > 80) return fail("name");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail("email");
  if (!role) return fail("invalid");

  const password = temporaryPassword();
  const admin = adminDb();
  const { data, error } = await admin.auth.admin.createUser({
    email, password, email_confirm: true, user_metadata: { full_name: names.full_name },
  });
  if (error) return failFrom(error);
  // The role is granted with the administrator's own session, so RLS has the last word.
  const { data: updated, error: updateError } = await (await db()).from("profiles")
    .update({ ...names, role, is_active: true }).eq("id", data.user.id).select("id").maybeSingle();
  if (updateError || !updated) {
    await admin.auth.admin.deleteUser(data.user.id);
    return updateError ? failFrom(updateError) : fail("forbidden");
  }
  revalidatePath("/team");
  return { ok: true, password };
}

export async function updateMember(_: Result, form: FormData): Promise<Result> {
  await requireMember("admin");
  const id = text(form, "id");
  const { role, ...names } = profileFields(form);
  if (names.full_name.length < 2 || names.full_name.length > 80) return fail("name");
  if (!role || !isId(id)) return fail("invalid");
  const { data, error } = await (await db()).from("profiles")
    .update({ ...names, role, is_active: form.get("is_active") === "on" }).eq("id", id).select("id").maybeSingle();
  if (error) return failFrom(error);
  if (!data) return fail("forbidden");
  revalidatePath("/", "layout");
  return ok;
}

export async function resetPassword(_: Result, form: FormData): Promise<Result> {
  await requireMember("admin");
  const id = text(form, "id");
  if (!isId(id)) return fail("invalid");
  const password = temporaryPassword();
  const admin = adminDb();
  // Flag first: if the second step fails the member is merely asked for a new password.
  const { error: flagError } = await admin.from("profiles").update({ must_change_password: true }).eq("id", id);
  if (flagError) return failFrom(flagError);
  const { error } = await admin.auth.admin.updateUserById(id, { password });
  if (error) return failFrom(error);
  revalidatePath("/team");
  return { ok: true, password };
}

export async function updateSettings(_: Result, form: FormData): Promise<Result> {
  await requireMember("admin");
  const work_days = [...new Set(form.getAll("work_days").map(Number))].filter((n) => n >= 0 && n <= 6).sort();
  const reminder_time = text(form, "reminder_time");
  if (!work_days.length || !/^\d{2}:\d{2}/.test(reminder_time)) return fail("invalid");
  const { data, error } = await (await db()).from("app_settings")
    .update({ timezone: text(form, "timezone"), reminder_time, work_days }).eq("id", true).select("id").maybeSingle();
  if (error) return failFrom(error);
  if (!data) return fail("forbidden");
  revalidatePath("/", "layout");
  return ok;
}
