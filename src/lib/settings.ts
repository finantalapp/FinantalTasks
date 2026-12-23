import "server-only";
import { cache } from "react";
import { db } from "@/lib/supabase/server";
import { dayIn } from "@/lib/dates";

export const getSettings = cache(async () => {
  const { data } = await (await db()).from("app_settings").select().maybeSingle();
  const settings = data ?? { timezone: "Asia/Riyadh", reminder_time: "16:00:00", work_days: [0, 1, 2, 3, 4] };
  return { ...settings, today: dayIn(settings.timezone) };
});
