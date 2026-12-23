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
  await service.from("tasks").delete().in("assigner_id", [boss.id, dev.id, other.id]);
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
    expect((await other.db.from("tasks").select().eq("id", otherTask)).data).toHaveLength(1);
  });
});

describe("developer", () => {
  it("sees only own tasks, logs and dashboard figures", async () => {
    const { data } = await dev.db.from("tasks").select().not("assignee_id", "is", null);
    expect(data!.length).toBeGreaterThan(0);
    expect(data!.every((t) => t.assignee_id === dev.id)).toBe(true);
    expect((await dev.db.from("task_events").select().eq("task_id", otherTask)).data).toHaveLength(0);
    const stats = (await dev.db.rpc("dashboard").throwOnError()).data as { total: number; members: { id: string }[] };
    expect(stats.total).toBe(data!.length);
    expect(stats.members.map((m) => m.id)).toEqual([dev.id]);
  });
  it("cannot assign, delete or reassign tasks", async () => {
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

describe("task workflows", () => {
  type Origin = Database["public"]["Enums"]["task_origin"];
  const create = async (who: Member, origin: Origin, assignee_id: string | null, title = `${origin} task`) =>
    (await who.db.from("tasks").insert({ title, origin, assignee_id }).select().single().throwOnError()).data!;
  const refused = async (who: Member, origin: Origin, assignee_id: string | null) =>
    (await who.db.from("tasks").insert({ title: "Not allowed", origin, assignee_id })).error?.code;
  const kinds = async (who: Member, task_id: string) =>
    (await who.db.from("notifications").select("kind").eq("task_id", task_id).order("id").throwOnError()).data!.map((n) => n.kind);
  const log = async (task_id: string) =>
    (await service.from("task_events").select().eq("task_id", task_id).order("id").throwOnError()).data!.map((e) => [e.field, e.old_value, e.new_value, e.actor_id]);
  const review = (who: Member, p_task: string, p_decision: Database["public"]["Enums"]["approval_status"], p_note = "") =>
    who.db.rpc("review_task", { p_task, p_decision, p_note });

  it("lets each role create only its own types, for the right person", async () => {
    for (const origin of ["assigned", "available"] as const) {
      expect(await refused(dev, origin, dev.id), origin).toBe("42501");
      expect(await refused(locked, origin, locked.id), origin).toBe("P0001"); // inactive_assignee
    }
    expect(["42501", "23514"]).toContain(await refused(dev, "available", null));
    for (const origin of ["self", "proposed"] as const) {
      expect(await refused(dev, origin, other.id), origin).toBe("42501");
      expect(await refused(boss, origin, boss.id), origin).toBe("42501");
      expect(await refused(boss, origin, dev.id), origin).toBe("42501");
      expect(await refused(locked, origin, locked.id), origin).toBe("P0001"); // inactive_assignee
    }
    expect(await refused(boss, "assigned", null)).toBe("23514");
    expect((await anon.from("tasks").insert({ title: "Nobody", origin: "self" })).error?.code).toBe("42501");
    expect((await anon.rpc("claim_task", { p_task: task })).error?.code).toBe("42501");
    expect((await anon.rpc("review_task", { p_task: task, p_decision: "approved", p_note: "" })).error?.code).toBe("42501");
  });

  it("cannot set approval or review fields directly", async () => {
    expect((await dev.db.from("tasks").insert({ title: "Pre-approved", origin: "proposed", assignee_id: dev.id, approval: "approved" })).error?.code).toBe("42501");
    const p = await create(dev, "proposed", dev.id);
    for (const who of [dev, boss, admin])
      for (const change of [{ approval: "approved" as const }, { reviewed_by: boss.id }, { origin: "self" as const }])
        expect((await who.db.from("tasks").update(change).eq("id", p.id)).error?.code).toBe("42501");
    expect((await read(p.id)).approval).toBe("pending");
  });

  it("offers an unassigned task to every developer until one claims it", async () => {
    const t = await create(boss, "available", null);
    for (const d of [dev, other]) {
      expect((await d.db.from("tasks").select().eq("id", t.id)).data).toHaveLength(1);
      expect(await kinds(d, t.id)).toEqual(["task_available"]);
    }
    expect((await locked.db.from("tasks").select().eq("id", t.id)).data).toHaveLength(0);
    // Looking is allowed; taking or changing it any other way is not.
    await dev.db.from("tasks").update({ assignee_id: dev.id }).eq("id", t.id);
    await dev.db.from("tasks").update({ progress: 50 }).eq("id", t.id);
    expect(await read(t.id)).toMatchObject({ assignee_id: null, progress: 0 });
    expect((await dev.db.from("notes").insert({ task_id: t.id, body: "Too early" })).error?.code).toBe("42501");
    expect((await boss.db.from("tasks").update({ progress: 50 }).eq("id", t.id)).error?.code).toBe("23514");
    for (const who of [boss, locked]) expect((await who.db.rpc("claim_task", { p_task: t.id })).error?.code).toBe("42501");

    await dev.db.rpc("claim_task", { p_task: t.id }).throwOnError();
    expect(await read(t.id)).toMatchObject({ assignee_id: dev.id, origin: "available", status: "not_started", received_on: today });
    expect((await other.db.rpc("claim_task", { p_task: t.id })).error?.message).toBe("already_claimed");
    expect((await other.db.from("tasks").select().eq("id", t.id)).data).toHaveLength(0);
    expect(await kinds(boss, t.id)).toEqual(["task_claimed"]);
    expect((await service.from("notifications").select().eq("task_id", t.id).eq("kind", "task_available").is("read_at", null)).data).toHaveLength(0);
    await dev.db.from("tasks").update({ status: "in_progress" }).eq("id", t.id).throwOnError();
    expect((await log(t.id)).slice(0, 2)).toEqual([
      ["created", "available", "available task", boss.id], ["claimed", null, `dev ${run}`, dev.id],
    ]);
    // Work in progress cannot quietly go back on offer.
    expect((await boss.db.from("tasks").update({ assignee_id: null }).eq("id", t.id)).error?.message).toContain("tasks_unclaimed_not_started");
    await boss.db.from("tasks").update({ status: "not_started", assignee_id: null }).eq("id", t.id).throwOnError();
    expect((await other.db.from("tasks").select().eq("id", t.id)).data).toHaveLength(1);
    await boss.db.from("tasks").update({ assignee_id: other.id }).eq("id", t.id).throwOnError();
    expect((await kinds(other, t.id)).at(-1)).toBe("task_assigned");
  });

  it("does not let assigned tasks be claimed", async () => {
    expect((await dev.db.rpc("claim_task", { p_task: otherTask })).error?.message).toBe("already_claimed");
    expect((await read(otherTask)).assignee_id).toBe(other.id);
  });

  it("gives a task to exactly one of many simultaneous claims", async () => {
    const extra = await member("racer", "developer");
    for (let round = 0; round < 15; round++) {
      const t = await create(boss, "available", null, `Race ${round}`);
      const racers = [dev, other, extra, dev, other, extra];
      const results = await Promise.all(racers.map((r) => r.db.rpc("claim_task", { p_task: t.id })));
      const winners = racers.filter((_, i) => !results[i].error);
      expect(winners).toHaveLength(1);
      expect(results.filter((r) => r.error).every((r) => r.error!.message === "already_claimed")).toBe(true);
      expect((await read(t.id)).assignee_id).toBe(winners[0].id);
      expect((await log(t.id)).filter(([f]) => f === "claimed")).toHaveLength(1);
      expect(await kinds(boss, t.id)).toEqual(["task_claimed"]);
    }
    await service.from("profiles").update({ is_active: false }).eq("id", extra.id).throwOnError();
  });

  it("lets a developer start their own task at once, visible to staff only", async () => {
    const t = await create(dev, "self", dev.id);
    expect(t).toMatchObject({ approval: "not_required", assigner_id: dev.id });
    await dev.db.from("tasks").update({ progress: 20 }).eq("id", t.id).throwOnError();
    await dev.db.from("tasks").update({ title: "Better title", due_on: "2099-01-01" }).eq("id", t.id).throwOnError();
    expect((await dev.db.from("tasks").update({ assignee_id: other.id }).eq("id", t.id)).error?.code).toBe("42501");
    expect((await boss.db.from("tasks").select().eq("id", t.id)).data).toHaveLength(1);
    expect((await other.db.from("tasks").select().eq("id", t.id)).data).toHaveLength(0);
    expect(await kinds(dev, t.id)).toEqual([]);
    for (const s of [admin, boss]) expect(await kinds(s, t.id)).toEqual(["self_task_created"]);
    expect(await kinds(other, t.id)).toEqual([]);
  });

  it("lets only the claimer return a claimed task, and only before work starts", async () => {
    const t = await create(boss, "available", null);
    const release = (who: Member, p_task = t.id) => who.db.rpc("release_task", { p_task });
    expect((await anon.rpc("release_task", { p_task: t.id })).error?.code).toBe("42501");
    expect((await release(dev)).error?.code).toBe("42501");
    await dev.db.rpc("claim_task", { p_task: t.id }).throwOnError();
    for (const who of [other, boss, locked]) expect((await release(who)).error?.code).toBe("42501");
    expect((await dev.db.from("tasks").update({ assignee_id: null }).eq("id", t.id)).error?.code).toBe("42501");
    await dev.db.from("tasks").update({ progress: 10 }).eq("id", t.id).throwOnError();
    expect((await release(dev)).error?.message).toBe("release_started");
    expect((await read(t.id)).assignee_id).toBe(dev.id);

    await dev.db.from("tasks").update({ status: "not_started" }).eq("id", t.id).throwOnError();
    await release(dev).throwOnError();
    expect(await read(t.id)).toMatchObject({ assignee_id: null, status: "not_started", progress: 0 });
    expect((await log(t.id)).at(-1)).toEqual(["assignee_id", `dev ${run}`, null, dev.id]);
    expect(await kinds(boss, t.id)).toEqual(["task_claimed", "task_released"]);
    expect((await kinds(other, t.id)).filter((k) => k === "task_available")).toHaveLength(2);
    await other.db.rpc("claim_task", { p_task: t.id }).throwOnError();

    // Assigned and self-started tasks were never on offer.
    expect((await release(dev, task)).error?.code).toBe("42501");
    expect((await release(dev, (await create(dev, "self", dev.id)).id)).error?.code).toBe("42501");
  });

  it("holds a proposal until it is approved, with a reason for anything else", async () => {
    const t = await create(dev, "proposed", dev.id);
    expect(t).toMatchObject({ approval: "pending", status: "not_started" });
    for (const s of [admin, boss]) expect(await kinds(s, t.id)).toEqual(["proposal_submitted"]);
    expect((await other.db.from("tasks").select().eq("id", t.id)).data).toHaveLength(0);
    for (const who of [dev, boss]) expect((await who.db.from("tasks").update({ progress: 10 }).eq("id", t.id)).error?.message).toContain("tasks_unapproved_not_started");
    expect((await dev.db.from("tasks").update({ title: "Edited under review" }).eq("id", t.id)).error?.code).toBe("42501");
    expect((await boss.db.from("tasks").update({ assignee_id: other.id }).eq("id", t.id)).error?.message).toBe("task_not_approved");

    expect((await review(dev, t.id, "approved")).error?.code).toBe("42501");
    expect((await review(boss, t.id, "changes_requested", "  ")).error?.message).toBe("reason_required");
    expect((await review(boss, t.id, "rejected")).error?.message).toBe("reason_required");
    expect((await review(boss, t.id, "pending", "x")).error?.message).toBe("invalid");

    await review(boss, t.id, "changes_requested", "Add the scope").throwOnError();
    expect(await read(t.id)).toMatchObject({ approval: "changes_requested", review_note: "Add the scope", reviewed_by: boss.id, status: "not_started" });
    expect((await dev.db.from("tasks").update({ progress: 10 }).eq("id", t.id)).error?.message).toContain("tasks_unapproved_not_started");
    await dev.db.from("tasks").update({ description: "Scope: login only" }).eq("id", t.id).throwOnError();
    expect((await read(t.id)).approval).toBe("pending");
    await review(admin, t.id, "approved").throwOnError();
    expect(await read(t.id)).toMatchObject({ approval: "approved", status: "not_started", reviewed_by: admin.id, received_on: today });
    expect((await review(boss, t.id, "rejected", "Too late")).error?.message).toBe("already_reviewed");

    await dev.db.from("tasks").update({ progress: 100 }).eq("id", t.id).throwOnError();
    expect((await dev.db.from("tasks").update({ title: "Changed after approval" }).eq("id", t.id)).error?.code).toBe("42501");
    expect(await kinds(dev, t.id)).toEqual(["proposal_returned", "proposal_approved"]);
    expect((await kinds(admin, t.id)).at(-1)).toBe("task_completed");
    expect((await log(t.id)).map(([f, , v, who]) => [f, v, who])).toEqual([
      ["created", "proposed task", dev.id],
      ["approval", "changes_requested", boss.id], ["review_note", "Add the scope", boss.id],
      ["description", null, dev.id], ["approval", "pending", dev.id],
      ["approval", "approved", admin.id],
      ["status", "completed", dev.id], ["progress", "100", dev.id],
    ]);
  });

  it("keeps a rejected proposal closed", async () => {
    const t = await create(dev, "proposed", dev.id);
    await review(boss, t.id, "rejected", "Out of scope").throwOnError();
    expect(await kinds(dev, t.id)).toEqual(["proposal_rejected"]);
    expect((await dev.db.from("tasks").update({ title: "Trying again" }).eq("id", t.id)).error?.code).toBe("42501");
    expect((await dev.db.from("tasks").update({ status: "in_progress" }).eq("id", t.id)).error?.message).toContain("tasks_unapproved_not_started");
    expect((await review(boss, t.id, "approved")).error?.message).toBe("already_reviewed");
  });

  it("accepts one of several simultaneous decisions", async () => {
    for (let round = 0; round < 8; round++) {
      const t = await create(dev, "proposed", dev.id);
      const results = await Promise.all([review(boss, t.id, "approved"), review(admin, t.id, "rejected", "No"), review(admin, t.id, "changes_requested", "More")]);
      expect(results.filter((r) => !r.error)).toHaveLength(1);
      expect(await kinds(dev, t.id)).toHaveLength(1);
    }
  });

  it("reports and counts assigned, claimed, self-started and approved tasks, and nothing else", async () => {
    const mine = await member("reporter", "developer");
    const claimed = await create(boss, "available", null, "Report claimed");
    await mine.db.rpc("claim_task", { p_task: claimed.id }).throwOnError();
    const approved = await create(mine, "proposed", mine.id, "Report approved");
    await review(boss, approved.id, "approved").throwOnError();
    const returned = await create(mine, "proposed", mine.id, "Report returned");
    await review(boss, returned.id, "changes_requested", "More").throwOnError();
    const rejected = await create(mine, "proposed", mine.id, "Report rejected");
    await review(boss, rejected.id, "rejected", "No").throwOnError();
    await create(mine, "proposed", mine.id, "Report pending");
    await create(boss, "available", null, "Report unclaimed");
    await create(mine, "self", mine.id, "Report self");
    await create(boss, "assigned", mine.id, "Report assigned");

    const { data: id } = await mine.db.rpc("approve_report", { p_date: today, p_summary: "" }).throwOnError();
    const { data } = await boss.db.from("daily_reports").select("snapshot").eq("id", id!).single().throwOnError();
    const tasks = (data!.snapshot as { tasks: { title: string; origin: string }[] }).tasks;
    expect(tasks.map((t) => [t.title, t.origin]).sort()).toEqual([
      ["Report approved", "proposed"], ["Report assigned", "assigned"], ["Report claimed", "available"], ["Report self", "self"],
    ]);
    expect((await mine.db.rpc("dashboard").throwOnError()).data).toMatchObject({ total: 4, not_started: 4 });
    await service.from("profiles").update({ is_active: false }).eq("id", mine.id).throwOnError();
  });

  it("opens attachments of an unclaimed task for reading only", async () => {
    const t = await create(boss, "available", null);
    const path = `${t.id}/${randomUUID()}.txt`, file = new Blob(["spec"], { type: "text/plain" });
    expect((await boss.db.storage.from("task-files").upload(path, file)).error).toBeNull();
    await boss.db.from("attachments").insert({ task_id: t.id, name: "spec.txt", path, size_bytes: 4 }).throwOnError();
    expect((await dev.db.storage.from("task-files").download(path)).error).toBeNull();
    expect((await locked.db.storage.from("task-files").download(path)).error).toBeTruthy();
    expect((await dev.db.storage.from("task-files").upload(`${t.id}/${randomUUID()}.txt`, file)).error).toBeTruthy();
    await other.db.rpc("claim_task", { p_task: t.id }).throwOnError();
    expect((await dev.db.storage.from("task-files").createSignedUrl(path, 60)).error).toBeTruthy();
    expect((await dev.db.from("attachments").select().eq("path", path)).data).toHaveLength(0);
    await boss.db.storage.from("task-files").remove([path]);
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
