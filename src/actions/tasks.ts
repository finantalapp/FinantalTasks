"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isStaff, requireMember } from "@/lib/auth";
import { isDay } from "@/lib/dates";
import { decisions, developerOrigins, isId, pick, priorities, staffOrigins, statuses, text } from "@/lib/forms";
import { fail, failFrom, ok, type Result } from "@/lib/result";
import { getSettings } from "@/lib/settings";
import { db } from "@/lib/supabase/server";

/**
 * Creates a task of the chosen type, or edits one. RLS and tasks_guard() decide who may do which;
 * a developer saving a returned proposal sends it back for review.
 */
export async function saveTask(_: Result, form: FormData): Promise<Result> {
  const me = await requireMember();
  const staff = isStaff(me);
  const id = text(form, "id");
  const title = text(form, "title");
  const due_on = text(form, "due_on") || null;
  const priority = pick(priorities, form.get("priority"));
  const description = text(form, "description");
  if (title.length < 3 || title.length > 160) return fail("title");
  if ((due_on && !isDay(due_on)) || !priority || description.length > 5000 || (id && !isId(id))) return fail("invalid");

  const { today } = await getSettings();
  const received_on = text(form, "received_on") || today;
  if (!isDay(received_on)) return fail("invalid");
  const values = { title, description, due_on, priority };
  const tasks = (await db()).from("tasks");

  if (id) {
    // Send only what was changed here, so an old form cannot undo a claim made in the meantime.
    const was = text(form, "assignee_was");
    const assignee = staff && form.has("assignee_id") ? text(form, "assignee_id") : was;
    if ([was, assignee].some((x) => x && !isId(x))) return fail("invalid");
    const received = form.has("received_on") && received_on !== text(form, "received_was") ? { received_on } : {};
    if (received.received_on && due_on && due_on < received_on) return fail("dates");
    const moved = assignee !== was;
    let query = tasks.update({ ...values, ...received, ...(moved && { assignee_id: assignee || null }) }).eq("id", id);
    if (moved) query = was ? query.eq("assignee_id", was) : query.is("assignee_id", null);
    const { data, error } = await query.select("id").maybeSingle();
    if (error) return failFrom(error);
    if (!data) return fail(moved ? "changed_meanwhile" : "forbidden");
  } else {
    const origin = pick(staff ? staffOrigins : developerOrigins, form.get("origin"));
    const assignee_id = origin === "assigned" ? text(form, "assignee_id") : origin === "available" ? null : me.id;
    if (!origin || (assignee_id !== null && !isId(assignee_id))) return fail("invalid");
    if (due_on && due_on < received_on) return fail("dates");
    const { data, error } = await tasks.insert({ ...values, received_on, origin, assignee_id }).select("id").single();
    if (error) return failFrom(error);
    revalidatePath("/", "layout");
    redirect(`/tasks/${data.id}`);
  }
  revalidatePath("/", "layout");
  redirect(`/tasks/${id}`);
}

/** First come, first served: the database lets exactly one claim through. */
export async function claimTask(_: Result, form: FormData): Promise<Result> {
  await requireMember("developer");
  const id = text(form, "id");
  if (!isId(id)) return fail("invalid");
  const { error } = await (await db()).rpc("claim_task", { p_task: id });
  if (error) return failFrom(error);
  revalidatePath("/", "layout");
  redirect(`/tasks/${id}`);
}

/** Hands a claimed task back, before work on it starts. */
export async function releaseTask(_: Result, form: FormData): Promise<Result> {
  await requireMember("developer");
  const id = text(form, "id");
  if (!isId(id)) return fail("invalid");
  const { error } = await (await db()).rpc("release_task", { p_task: id });
  if (error) return failFrom(error);
  revalidatePath("/", "layout");
  redirect("/tasks/available");
}

export async function reviewTask(_: Result, form: FormData): Promise<Result> {
  await requireMember("admin", "supervisor");
  const id = text(form, "id");
  const decision = pick(decisions, form.get("intent"));
  const note = text(form, "note");
  if (!isId(id) || !decision || note.length > 1000) return fail("invalid");
  if (decision !== "approved" && !note) return fail("reason_required");
  const { error } = await (await db()).rpc("review_task", { p_task: id, p_decision: decision, p_note: note });
  if (error) return failFrom(error);
  revalidatePath("/", "layout");
  return ok;
}

/** Progress and status, by the assignee or by staff. */
export async function updateTask(id: string, change: { status?: string; progress?: number }) {
  await requireMember();
  const status = pick(statuses, change.status);
  const progress = change.progress;
  if (!isId(id) || (!status && progress === undefined)) return fail("invalid");
  if (progress !== undefined && (!Number.isInteger(progress) || progress < 0 || progress > 100)) return fail("invalid");
  const { data, error } = await (await db()).from("tasks").update({ status, progress }).eq("id", id)
    .select("status, progress").maybeSingle();
  if (error) return failFrom(error);
  if (!data) return fail("forbidden");
  revalidatePath("/", "layout");
  return { ...ok, task: data };
}

export async function deleteTask(_: Result, form: FormData): Promise<Result> {
  await requireMember("admin");
  const id = text(form, "id");
  if (!isId(id)) return fail("invalid");
  const supabase = await db();
  const { data: files } = await supabase.from("attachments").select("path").eq("task_id", id);
  if (files?.length) {
    const { error } = await supabase.storage.from("task-files").remove(files.map((f) => f.path));
    if (error) return fail("generic");
  }
  const { data, error } = await supabase.from("tasks").delete().eq("id", id).select("id").maybeSingle();
  if (error) return failFrom(error);
  if (!data) return fail("forbidden");
  revalidatePath("/", "layout");
  redirect("/tasks");
}

/** Records a file the browser has just uploaded. RLS re-checks both the task and the uploader. */
export async function addAttachment(file: { task_id: string; name: string; path: string; size_bytes: number; mime_type: string }): Promise<Result> {
  await requireMember();
  const { error } = await (await db()).from("attachments").insert({
    task_id: file.task_id, name: file.name.slice(-200), path: file.path, size_bytes: file.size_bytes,
    mime_type: file.mime_type || "application/octet-stream",
  });
  if (error) return failFrom(error);
  revalidatePath(`/tasks/${file.task_id}`);
  return ok;
}

export async function deleteAttachment(_: Result, form: FormData): Promise<Result> {
  await requireMember();
  const id = text(form, "id");
  if (!isId(id)) return fail("invalid");
  const supabase = await db();
  const { data, error } = await supabase.from("attachments").delete().eq("id", id).select("path, task_id").maybeSingle();
  if (error) return failFrom(error);
  if (!data) return fail("forbidden");
  await supabase.storage.from("task-files").remove([data.path]);
  revalidatePath(`/tasks/${data.task_id}`);
  return ok;
}
