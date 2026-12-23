import Link from "next/link";
import { isStaff, type Member } from "@/lib/auth";
import { getI18n } from "@/lib/i18n/server";
import { db } from "@/lib/supabase/server";

/** Tasks, tasks on offer and proposals. The approvals count is what waits on this person. */
export async function TaskTabs({ me, current }: { me: Member; current: "all" | "mine" | "available" | "approvals" }) {
  const { t } = await getI18n();
  const staff = isStaff(me);
  const supabase = await db();
  const count = () => supabase.from("tasks").select("id", { count: "exact", head: true });
  const [available, waiting] = await Promise.all([
    count().is("assignee_id", null),
    staff ? count().eq("approval", "pending") : count().eq("approval", "changes_requested").eq("assignee_id", me.id),
  ]);
  const tabs = [
    staff ? { key: "all", href: "/tasks", label: t.tasks.tabs.all } : { key: "mine", href: "/my-tasks", label: t.nav.myTasks },
    { key: "available", href: "/tasks/available", label: t.tasks.tabs.available, count: available.count },
    { key: "approvals", href: "/tasks/approvals", label: t.tasks.tabs.approvals, count: waiting.count },
  ];
  return (
    <nav aria-label={t.nav.tasks} className="mb-5 flex gap-5 overflow-x-auto border-b border-line">
      {tabs.map((tab) => (
        <Link
          key={tab.key} href={tab.href} aria-current={tab.key === current ? "page" : undefined}
          className="-mb-px flex min-h-10.5 items-center gap-1.5 border-b-2 border-transparent whitespace-nowrap text-muted -outline-offset-2 hover:text-ink aria-[current]:border-brand aria-[current]:font-semibold aria-[current]:text-brand"
        >
          {tab.label}
          {!!tab.count && <span className="num rounded-full bg-brand-soft px-1.5 text-sm leading-5 font-semibold text-brand">{tab.count}</span>}
        </Link>
      ))}
    </nav>
  );
}
