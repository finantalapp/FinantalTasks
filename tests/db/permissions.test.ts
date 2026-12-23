import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/lib/database.types";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const publishable = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const secret = process.env.SUPABASE_SECRET_KEY!;
if (!/^http:\/\/(127\.0\.0\.1|localhost)/.test(url ?? "")) throw new Error("Database tests only run against a local stack.");

type DB = SupabaseClient<Database>;
type Role = Database["public"]["Enums"]["user_role"];
const options = { auth: { persistSession: false, autoRefreshToken: false } };
const service: DB = createClient<Database>(url, secret, options);
const anon: DB = createClient<Database>(url, publishable, options);
const password = "Test-password-1";
const run = randomUUID().slice(0, 8);

async function member(key: string, role: Role, active = true) {
  const email = `${key}-${run}@test.local`;
  const { data, error } = await service.auth.admin.createUser({
    email, password, email_confirm: true, user_metadata: { full_name: `${key} ${run}` },
  });
  if (error) throw error;
  if (active) await service.from("profiles").update({ role, is_active: true }).eq("id", data.user.id).throwOnError();
  const db: DB = createClient<Database>(url, publishable, options);
  const signIn = await db.auth.signInWithPassword({ email, password });
  if (signIn.error) throw signIn.error;
  return { id: data.user.id, email, db };
}

type Member = Awaited<ReturnType<typeof member>>;
let admin: Member, boss: Member, dev: Member, other: Member, locked: Member;
let task: string, otherTask: string, today: string;

async function newTask(assignee: string, title = "Task for tests") {
  const { data } = await boss.db.from("tasks").insert({ title, assignee_id: assignee }).select().single().throwOnError();
  return data!;
}
const read = async (id: string) => (await service.from("tasks").select().eq("id", id).single().throwOnError()).data!;

beforeAll(async () => {
  admin = await member("admin", "admin");
  boss = await member("boss", "supervisor");
  dev = await member("dev", "developer");
  other = await member("other", "developer");
  locked = await member("locked", "developer", false);
  task = (await newTask(dev.id)).id;
  otherTask = (await newTask(other.id)).id;
  today = ((await boss.db.rpc("dashboard").throwOnError()).data as { today: string }).today;
});

afterAll(async () => {
  // Approved reports are immutable by design, so test accounts are locked rather than deleted.
  for (const m of [admin, boss, dev, other, locked]) if (m) await service.from("profiles").update({ is_active: false }).eq("id", m.id);
  await service.from("tasks").delete().in("assignee_id", [dev.id, other.id]);
});

const tables = ["app_settings", "profiles", "tasks", "task_events", "notes", "attachments", "daily_reports", "notifications"] as const;

describe("access without an active account", () => {
  it("rejects public sign-up", async () => {
    const { error } = await createClient(url, publishable, options).auth.signUp({ email: `new-${run}@test.local`, password });
    expect(error?.code).toBe("signup_disabled");
  });
  it.each(tables)("anonymous visitors cannot read %s", async (t) => {
    const { data, error } = await anon.from(t).select();
    expect(error?.code).toBe("42501");
    expect(data).toBeNull();
  });
  it("anonymous visitors cannot call functions", async () => {
    expect((await anon.rpc("dashboard")).error).toBeTruthy();
    expect((await anon.rpc("approve_report", { p_date: today, p_summary: "" })).error).toBeTruthy();
  });
  it("a locked account sees only its own profile", async () => {
    for (const t of tables) {
      const { data } = await locked.db.from(t).select();
      expect(data, t).toHaveLength(t === "profiles" ? 1 : 0);
    }
  });
  it("a locked account cannot activate itself", async () => {
    await locked.db.from("profiles").update({ is_active: true, role: "admin" }).eq("id", locked.id);
    const { data } = await service.from("profiles").select().eq("id", locked.id).single();
    expect(data).toMatchObject({ is_active: false, role: "developer" });
  });
  it("sign-up metadata cannot grant a role", async () => {
    const { data } = await service.auth.admin.createUser({
      email: `meta-${run}@test.local`, password, user_metadata: { full_name: "Meta", role: "admin", is_active: true },
    });
    const p = await service.from("profiles").select().eq("id", data.user!.id).single();
    expect(p.data).toMatchObject({ is_active: false, role: "developer" });
    await service.auth.admin.deleteUser(data.user!.id);
  });
  it("deactivation takes effect on a live session", async () => {
    await service.from("profiles").update({ is_active: false }).eq("id", other.id).throwOnError();
    expect((await other.db.from("tasks").select()).data).toHaveLength(0);
    await service.from("profiles").update({ is_active: true }).eq("id", other.id).throwOnError();
    expect((await other.db.from("tasks").select()).data).toHaveLength(1);
  });
});

describe("developer", () => {
  it("sees only own tasks, logs and dashboard figures", async () => {
    const { data } = await dev.db.from("tasks").select();
    expect(data!.length).toBeGreaterThan(0);
    expect(data!.every((t) => t.assignee_id === dev.id)).toBe(true);
    expect((await dev.db.from("task_events").select().eq("task_id", otherTask)).data).toHaveLength(0);
    const stats = (await dev.db.rpc("dashboard").throwOnError()).data as { total: number; members: { id: string }[] };
    expect(stats.total).toBe(data!.length);
    expect(stats.members.map((m) => m.id)).toEqual([dev.id]);
  });
  it("cannot create, delete or reassign tasks", async () => {
    expect((await dev.db.from("tasks").insert({ title: "Not allowed", assignee_id: dev.id })).error?.code).toBe("42501");
    await dev.db.from("tasks").delete().eq("id", task);
    expect((await dev.db.from("tasks").update({ assignee_id: other.id }).eq("id", task)).error?.code).toBe("42501");
    expect((await dev.db.from("tasks").update({ due_on: "2099-01-01" }).eq("id", task)).error?.code).toBe("42501");
    expect((await read(task)).assignee_id).toBe(dev.id);
  });
  it("updates own progress but not a colleague's", async () => {
    await dev.db.from("tasks").update({ progress: 40 }).eq("id", task).throwOnError();
    expect(await read(task)).toMatchObject({ progress: 40, status: "in_progress" });
    await dev.db.from("tasks").update({ progress: 90 }).eq("id", otherTask);
    expect((await read(otherTask)).progress).toBe(0);
  });
  it("cannot forge log entries or notifications", async () => {
    expect((await dev.db.from("task_events").insert({ task_id: task, field: "status" })).error?.code).toBe("42501");
    expect((await dev.db.from("notifications").insert({ user_id: boss.id, kind: "task_assigned" })).error?.code).toBe("42501");
  });
  it("cannot change roles or settings", async () => {
    await dev.db.from("profiles").update({ role: "admin" }).eq("id", dev.id);
    expect((await service.from("profiles").select("role").eq("id", dev.id).single()).data!.role).toBe("developer");
    await dev.db.from("app_settings").update({ timezone: "UTC" }).eq("id", true);
    expect((await service.from("app_settings").select().single()).data!.timezone).not.toBe("UTC");
  });
  it("writes notes on own tasks only, and cannot impersonate", async () => {
    await dev.db.from("notes").insert({ task_id: task, kind: "note", body: "Looks fine" }).throwOnError();
    expect((await dev.db.from("notes").insert({ task_id: otherTask, body: "Intruding" })).error?.code).toBe("42501");
    expect((await dev.db.from("notes").insert({ body: "As boss", author_id: boss.id })).error?.code).toBe("42501");
    expect((await other.db.from("notes").select().eq("task_id", task)).data).toHaveLength(0);
  });
});

describe("supervisor", () => {
  it("sees everyone's work and assigns tasks as themselves", async () => {
    const t = await newTask(dev.id);
    expect(t.assigner_id).toBe(boss.id);
    expect((await boss.db.from("tasks").select().in("id", [task, otherTask])).data).toHaveLength(2);
    expect((await boss.db.from("tasks").insert({ title: "Forged", assignee_id: dev.id, assigner_id: admin.id })).error?.code).toBe("42501");
  });
  it("cannot assign to a locked account", async () => {
    expect((await boss.db.from("tasks").insert({ title: "To nobody", assignee_id: locked.id })).error?.message).toBe("inactive_assignee");
  });
  it("cannot delete tasks, manage accounts or approve reports", async () => {
    await boss.db.from("tasks").delete().eq("id", task);
    expect((await read(task)).id).toBe(task);
    await boss.db.from("profiles").update({ role: "admin" }).eq("id", boss.id);
    expect((await service.from("profiles").select("role").eq("id", boss.id).single()).data!.role).toBe("supervisor");
    expect((await boss.db.rpc("approve_report", { p_date: today, p_summary: "" })).error?.code).toBe("42501");
  });
});

describe("administrator", () => {
  it("changes roles", async () => {
    await admin.db.from("profiles").update({ role: "supervisor" }).eq("id", other.id).throwOnError();
    expect((await other.db.from("tasks").select().eq("id", task)).data).toHaveLength(1);
    await admin.db.from("profiles").update({ role: "developer" }).eq("id", other.id).throwOnError();
    expect((await other.db.from("tasks").select().eq("id", task)).data).toHaveLength(0);
  });
  it("cannot remove the last administrator", async () => {
    const { data: others } = await service.from("profiles").select("id").eq("role", "admin").eq("is_active", true).neq("id", admin.id);
    const ids = others!.map((o) => o.id);
    if (ids.length) await service.from("profiles").update({ is_active: false }).in("id", ids).throwOnError();
    const { error } = await admin.db.from("profiles").update({ role: "developer" }).eq("id", admin.id);
    if (ids.length) await service.from("profiles").update({ is_active: true }).in("id", ids).throwOnError();
    expect(error?.message).toBe("last_admin");
  });
  it("deletes tasks", async () => {
    const t = await newTask(dev.id);
    await admin.db.from("tasks").delete().eq("id", t.id).throwOnError();
    expect((await service.from("tasks").select().eq("id", t.id)).data).toHaveLength(0);
  });
});

describe("task rules", () => {
  it("keeps status and progress consistent and logs each change", async () => {
    const { id } = await newTask(dev.id);
    const set = (v: { status?: Database["public"]["Enums"]["task_status"]; progress?: number }) =>
      dev.db.from("tasks").update(v).eq("id", id).throwOnError();
    await set({ status: "completed" });
    expect(await read(id)).toMatchObject({ progress: 100, status: "completed" });
    expect((await read(id)).completed_at).toBeTruthy();
    await set({ status: "in_progress" });
    expect(await read(id)).toMatchObject({ progress: 90, status: "in_progress", completed_at: null });
    await set({ progress: 100 });
    expect((await read(id)).status).toBe("completed");
    await set({ progress: 50 });
    expect((await read(id)).status).toBe("in_progress");
    await set({ status: "not_started" });
    expect((await read(id)).progress).toBe(0);
    const { data } = await dev.db.from("task_events").select().eq("task_id", id).order("id");
    expect(data![0].field).toBe("created");
    expect(data!.filter((e) => e.field === "status")).toHaveLength(5);
    expect(data!.slice(1).every((e) => e.actor_id === dev.id)).toBe(true);
  });
  it("rejects a due date before the received date", async () => {
    const { error } = await boss.db.from("tasks").insert({ title: "Backwards", assignee_id: dev.id, received_on: "2026-05-02", due_on: "2026-05-01" });
    expect(error?.code).toBe("23514");
  });
});

describe("daily reports", () => {
  it("freezes an approved report against later task changes and edits", async () => {
    await dev.db.rpc("save_report_draft", { p_date: today, p_summary: "Draft" }).throwOnError();
    expect((await boss.db.from("daily_reports").select().eq("author_id", dev.id)).data).toHaveLength(0);

    const { data: id } = await dev.db.rpc("approve_report", { p_date: today, p_summary: "Done for today" }).throwOnError();
    const before = (await boss.db.from("daily_reports").select().eq("id", id!).single().throwOnError()).data!;
    const snapshot = before.snapshot as { summary: string; tasks: { progress: number; progress_before: number; number: number }[] };
    const number = (await read(task)).number;
    expect(snapshot.summary).toBe("Done for today");
    expect(snapshot.tasks.find((t) => t.number === number)).toMatchObject({ progress: 40, progress_before: 0 });

    await dev.db.from("tasks").update({ progress: 75 }).eq("id", task).throwOnError();
    await boss.db.from("tasks").update({ title: "Renamed afterwards" }).eq("id", task).throwOnError();
    const after = (await boss.db.from("daily_reports").select().eq("id", id!).single().throwOnError()).data!;
    expect(after).toEqual(before);

    expect((await dev.db.rpc("approve_report", { p_date: today, p_summary: "Again" })).error?.message).toBe("report_already_approved");
    expect((await dev.db.rpc("save_report_draft", { p_date: today, p_summary: "Again" })).error?.message).toBe("report_already_approved");
    expect((await dev.db.from("daily_reports").update({ summary: "x" }).eq("id", id!)).error?.code).toBe("42501");
    expect((await service.from("daily_reports").update({ summary: "x" }).eq("id", id!)).error?.message).toBe("report_already_approved");
    expect((await service.from("daily_reports").delete().eq("id", id!)).error?.message).toBe("report_already_approved");
  });
  it("hides a developer's report from other developers", async () => {
    expect((await other.db.from("daily_reports").select().eq("author_id", dev.id)).data).toHaveLength(0);
  });
  it("cannot be inserted directly or dated outside the open window", async () => {
    expect((await other.db.from("daily_reports").insert({ report_date: today, status: "approved", snapshot: {}, approved_at: today })).error?.code).toBe("42501");
    for (const p_date of ["2020-01-01", "2099-01-01"])
      expect((await other.db.rpc("approve_report", { p_date, p_summary: "" })).error?.message).toBe("report_date_closed");
  });
});

describe("notifications", () => {
  it("tells the assignee about a new task and staff about a support request", async () => {
    const t = await newTask(dev.id);
    const mine = await dev.db.from("notifications").select().eq("task_id", t.id);
    expect(mine.data!.map((n) => n.kind)).toEqual(["task_assigned"]);
    await dev.db.from("notes").insert({ task_id: t.id, kind: "support", body: "Need access" }).throwOnError();
    for (const who of [admin, boss]) {
      const { data } = await who.db.from("notifications").select().eq("task_id", t.id);
      expect(data!.map((n) => n.kind)).toEqual(["support_requested"]);
    }
    expect((await other.db.from("notifications").select().eq("task_id", t.id)).data).toHaveLength(0);
  });
  it("can be marked read only by their owner, and nothing else can change", async () => {
    const { data } = await dev.db.from("notifications").select().limit(1).single();
    await boss.db.from("notifications").update({ read_at: new Date().toISOString() }).eq("id", data!.id);
    expect((await service.from("notifications").select().eq("id", data!.id).single()).data!.read_at).toBeNull();
    await dev.db.from("notifications").update({ read_at: new Date().toISOString() }).eq("id", data!.id).throwOnError();
    expect((await dev.db.from("notifications").update({ kind: "note_added" }).eq("id", data!.id)).error?.code).toBe("42501");
  });
});

describe("attachments", () => {
  it("follow the access rules of their task", async () => {
    const path = `${task}/${randomUUID()}.txt`;
    const file = new Blob(["hello"], { type: "text/plain" });
    expect((await dev.db.storage.from("task-files").upload(path, file)).error).toBeNull();
    await dev.db.from("attachments").insert({ task_id: task, name: "ملف.txt", path, size_bytes: 5 }).throwOnError();

    expect((await boss.db.storage.from("task-files").download(path)).error).toBeNull();
    expect((await other.db.storage.from("task-files").download(path)).error).toBeTruthy();
    expect((await anon.storage.from("task-files").download(path)).error).toBeTruthy();
    expect((await other.db.from("attachments").select().eq("path", path)).data).toHaveLength(0);

    expect((await other.db.storage.from("task-files").upload(`${task}/${randomUUID()}.txt`, file)).error).toBeTruthy();
    expect((await dev.db.storage.from("task-files").upload(`loose-${run}.txt`, file)).error).toBeTruthy();
    expect((await dev.db.from("attachments").insert({ task_id: task, name: "x", path: `${otherTask}/x`, size_bytes: 1 })).error?.code).toBe("23514");

    await other.db.storage.from("task-files").remove([path]);
    expect((await dev.db.storage.from("task-files").download(path)).error).toBeNull();
    await dev.db.storage.from("task-files").remove([path]);
    expect((await service.storage.from("task-files").download(path)).error).toBeTruthy();
  });
});
