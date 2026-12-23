"use server";
import { redirect } from "next/navigation";
import { getMember } from "@/lib/auth";
import { strongPassword } from "@/lib/forms";
import { fail, failFrom, ok, type Result } from "@/lib/result";
import { adminDb } from "@/lib/supabase/admin";
import { db } from "@/lib/supabase/server";

export async function signIn(_: Result, form: FormData): Promise<Result> {
  const supabase = await db();
  const { error } = await supabase.auth.signInWithPassword({
    email: String(form.get("email") ?? "").trim(),
    password: String(form.get("password") ?? ""),
  });
  if (error) return fail(error.code === "over_request_rate_limit" ? "rate" : error.status === 400 ? "credentials" : "generic");
  redirect("/");
}

export async function signOut() {
  await (await db()).auth.signOut({ scope: "local" });
  redirect("/login");
}

export async function changePassword(_: Result, form: FormData): Promise<Result> {
  const member = await getMember();
  if (!member?.is_active) redirect("/login");
  const password = String(form.get("password") ?? "");
  if (!strongPassword(password)) return fail("weak_password");
  if (password !== form.get("confirm")) return fail("mismatch");
  const { error } = await (await db()).auth.updateUser({ password });
  if (error) return failFrom(error);
  if (member.must_change_password) {
    const { error: flagError } = await adminDb().from("profiles").update({ must_change_password: false }).eq("id", member.id);
    if (flagError) return failFrom(flagError);
    redirect("/");
  }
  return ok;
}
