"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireMember } from "@/lib/auth";
import { isDay } from "@/lib/dates";
import { isId, pick, priorities, statuses, text } from "@/lib/forms";
import { fail, failFrom, ok, type Result } from "@/lib/result";
import { db } from "@/lib/supabase/server";

export async function saveTask(_: Result, form: FormData): Promise<Result> {
  await requireMember("admin", "supervisor");
  const id = text(form, "id");
  const title = text(form, "title");
  const received_on = text(form, "received_on");
  const due_on = text(form, "due_on") || null;
  const priority = pick(priorities, form.get("priority"));
  const assignee_id = text(form, "assignee_id");
  const description = text(form, "description");
  if (title.length < 3 || title.length > 160) return fail("title");
  if (!isDay(received_on) || (due_on && !isDay(due_on)) || !priority || !isId(assignee_id) || description.length > 5000 || (id && !isId(id)))
    return fail("invalid");
  if (due_on && due_on < received_on) return fail("dates");

  const values = { title, description, assignee_id, received_on, due_on, priority };
  const tasks = (await db()).from("tasks");
  const { data, error } = id
    ? await tasks.update(values).eq("id", id).select("id").maybeSingle()
    : await tasks.insert(values).select("id").single();
  if (error) return failFrom(error);
  if (!data) return fail("forbidden");
  revalidatePath("/", "layout");
  redirect(`/tasks/${data.id}`);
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
