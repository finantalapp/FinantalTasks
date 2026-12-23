import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "@/lib/database.types";
import { supabaseKey, supabaseUrl } from "@/lib/env";

/** Used only to upload files straight to Storage, where RLS applies. */
export const browserDb = () => createBrowserClient<Database>(supabaseUrl(), supabaseKey());
