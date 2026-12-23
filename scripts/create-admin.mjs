// Creates the first administrator:
//   npm run admin:create -- "Full Name" name@company.com
import { randomInt } from "node:crypto";
import { existsSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const [name, email] = process.argv.slice(2);
const { NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SECRET_KEY: key } = process.env;
if (!name || !email || !url || !key) {
  console.error('Usage: npm run admin:create -- "Full Name" email\nNeeds NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY.');
  process.exit(1);
}

const db = createClient(url, key, { auth: { persistSession: false } });
const { count, error: countError } = await db
  .from("profiles").select("id", { count: "exact", head: true }).eq("role", "admin").eq("is_active", true);
if (countError) throw countError;
if (count) {
  console.error("An administrator already exists. Add further members from the Team page.");
  process.exit(1);
}

const letters = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789";
const password = Array.from({ length: 14 }, () => letters[randomInt(letters.length)]).join("") + "7a";
const { data, error } = await db.auth.admin.createUser({
  email, password, email_confirm: true, user_metadata: { full_name: name },
});
if (error) throw error;
const { error: updateError } = await db.from("profiles").update({ role: "admin", is_active: true }).eq("id", data.user.id);
if (updateError) {
  await db.auth.admin.deleteUser(data.user.id);
  throw updateError;
}
console.log(`Administrator created: ${email}\nTemporary password (shown once, must be changed at first sign-in): ${password}`);
