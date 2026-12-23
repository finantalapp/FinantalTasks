"use server";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";

const options = { path: "/", maxAge: 31_536_000, sameSite: "lax" as const, httpOnly: true, secure: process.env.NODE_ENV === "production" };

export async function setPreference(form: FormData) {
  const store = await cookies();
  const locale = form.get("locale");
  const theme = form.get("theme");
  if (locale === "ar" || locale === "en") store.set("locale", locale, options);
  if (theme === "light" || theme === "dark" || theme === "auto") store.set("theme", theme, options);
  revalidatePath("/", "layout");
}
