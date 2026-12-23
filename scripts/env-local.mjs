// Writes .env.local for the local Supabase stack (npm run db:start first).
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

if (existsSync(".env.local") && !/127\.0\.0\.1|localhost/.test(readFileSync(".env.local", "utf8"))) {
  console.error(".env.local points to a hosted project; not overwriting it.");
  process.exit(1);
}
const out = execFileSync("npx", ["supabase", "status", "-o", "json"], { stdio: ["ignore", "pipe", "ignore"] }).toString();
const s = JSON.parse(out);
writeFileSync(
  ".env.local",
  `NEXT_PUBLIC_SUPABASE_URL=${s.API_URL}
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${s.PUBLISHABLE_KEY}
SUPABASE_SECRET_KEY=${s.SECRET_KEY}
`,
);
console.log(".env.local is ready for the local stack.");
