"use server";
import { revalidatePath } from "next/cache";
import { requireMember } from "@/lib/auth";
import { isId, kinds, pick, text } from "@/lib/forms";
import { fail, failFrom, ok, type Result } from "@/lib/result";
import { db } from "@/lib/supabase/server";

export async function addNote(_: Result, form: FormData): Promise<Result> {
  await requireMember();
  const kind = pick(kinds, form.get("kind"));
  const body = text(form, "body");
  const task_id = text(form, "task_id") || null;
  if (body.length < 2) return fail("note");
  if (!kind || body.length > 3000 || (task_id && !isId(task_id))) return fail("invalid");
  const { error } = await (await db()).from("notes").insert({ kind, body, task_id });
  if (error) return failFrom(error);
  revalidatePath("/", "layout");
  return ok;
}

export async function resolveNote(_: Result, form: FormData): Promise<Result> {
  await requireMember();
  const id = text(form, "id");
  if (!isId(id)) return fail("invalid");
  const { data, error } = await (await db()).from("notes").update({ is_resolved: form.get("resolved") === "true" })
    .eq("id", id).select("id").maybeSingle();
  if (error) return failFrom(error);
  if (!data) return fail("forbidden");
  revalidatePath("/", "layout");
  return ok;
}
