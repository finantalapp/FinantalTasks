import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { supabaseSecret, supabaseUrl } from "@/lib/env";

/**
 * Bypasses RLS. Only for account management, and only after requireMember("admin")
 * (or for the caller's own password flag).
 */
export const adminDb = () =>
  createClient<Database>(supabaseUrl(), supabaseSecret(), { auth: { persistSession: false, autoRefreshToken: false } });
