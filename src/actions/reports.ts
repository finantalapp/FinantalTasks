"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireMember } from "@/lib/auth";
import { isDay } from "@/lib/dates";
import { text } from "@/lib/forms";
import { fail, failFrom, ok, type Result } from "@/lib/result";
import { db } from "@/lib/supabase/server";

export async function submitReport(_: Result, form: FormData): Promise<Result> {
  await requireMember("developer");
  const args = { p_date: text(form, "date"), p_summary: text(form, "summary") };
  if (!isDay(args.p_date) || args.p_summary.length > 3000) return fail("invalid");
  const supabase = await db();
  if (form.get("intent") !== "approve") {
    const { error } = await supabase.rpc("save_report_draft", args);
    return error ? failFrom(error) : ok;
  }
  const { data, error } = await supabase.rpc("approve_report", args);
  if (error) return failFrom(error);
  revalidatePath("/", "layout");
  redirect(`/reports/${data}`);
}
