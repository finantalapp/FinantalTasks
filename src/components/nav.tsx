"use client";
import { ChartNoAxesColumn, CircleAlert, FileCheck2, ListChecks, SquareKanban, Users } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { useI18n } from "./i18n";

const items = [
  { href: "/", key: "dashboard", icon: ChartNoAxesColumn, staff: null },
  { href: "/my-tasks", key: "myTasks", icon: ListChecks, staff: null },
  { href: "/tasks", key: "tasks", icon: SquareKanban, staff: true },
  { href: "/reports", key: "reports", icon: FileCheck2, staff: null },
  { href: "/notes", key: "notes", icon: CircleAlert, staff: null },
  { href: "/team", key: "team", icon: Users, staff: true },
] as const;

export function Nav({ staff, bottom = false }: { staff: boolean; bottom?: boolean }) {
  const { t } = useI18n();
  const path = usePathname();
  // On phones staff reach their own tasks from the task page, which keeps five targets.
  const shown = items.filter((i) => (!i.staff || staff) && !(bottom && staff && i.key === "myTasks"));
  return (
    <nav aria-label={t.app.name} className={bottom ? "grid auto-cols-fr grid-flow-col" : "space-y-1"}>
      {shown.map(({ href, key, icon: Icon }) => {
        const mine = !staff && path.startsWith("/tasks/") && key === "myTasks";
        const active = mine || (href === "/" ? path === "/" : path.startsWith(href));
        return (
          <Link
            key={key} href={href} aria-current={active ? "page" : undefined}
            className={bottom
              ? "flex flex-col items-center gap-0.5 py-2 text-xs text-muted aria-[current]:font-semibold aria-[current]:text-brand"
              : "flex min-h-10 items-center gap-3 rounded-lg px-3 text-muted hover:bg-sunken hover:text-ink aria-[current]:bg-brand-soft aria-[current]:font-semibold aria-[current]:text-brand"}
          >
            <Icon aria-hidden className="size-5" strokeWidth={1.8} />
            {bottom ? t.nav.short[key] : t.nav[key]}
          </Link>
        );
      })}
    </nav>
  );
}

/** Brings the page up to date when the user comes back to the tab. */
export function RefreshOnReturn() {
  const router = useRouter();
  useEffect(() => {
    let left = Date.now();
    const onChange = () => {
      if (document.hidden) left = Date.now();
      else if (Date.now() - left > 60_000) router.refresh();
    };
    document.addEventListener("visibilitychange", onChange);
    return () => document.removeEventListener("visibilitychange", onChange);
  }, [router]);
  return null;
}
