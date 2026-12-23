"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireMember } from "@/lib/auth";
import { db } from "@/lib/supabase/server";

export async function openNotification(form: FormData) {
  await requireMember();
  const id = Number(form.get("id"));
  if (!Number.isSafeInteger(id)) return;
  const { data } = await (await db()).from("notifications").update({ read_at: new Date().toISOString() })
    .eq("id", id).select("task_id, kind").maybeSingle();
  revalidatePath("/", "layout");
  if (data?.kind === "report_reminder") redirect("/reports/compose");
  if (data?.task_id) redirect(`/tasks/${data.task_id}`);
}

export async function readAll() {
  const me = await requireMember();
  await (await db()).from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", me.id).is("read_at", null);
  revalidatePath("/", "layout");
}
