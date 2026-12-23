import type { Metadata } from "next";
import { openNotification, readAll } from "@/actions/notifications";
import { button, Empty, PageHeader } from "@/components/ui";
import { requireMember } from "@/lib/auth";
import { fill } from "@/lib/i18n";
import { getI18n } from "@/lib/i18n/server";
import { must } from "@/lib/queries";
import { db } from "@/lib/supabase/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).t.nav.notifications };
}

export default async function NotificationsPage() {
  await requireMember();
  const { t, f } = await getI18n();
  const items = must(await (await db()).from("notifications").select("id, kind, payload, read_at, created_at").order("id", { ascending: false }).limit(100));
  return (
    <>
      <PageHeader title={t.nav.notifications}>
        {items.some((n) => !n.read_at) && <form action={readAll}><button className={button("quiet")}>{t.notifications.readAll}</button></form>}
      </PageHeader>
      {items.length ? (
        <ul className="panel max-w-3xl divide-y divide-line overflow-hidden">
          {items.map((n) => (
            <li key={n.id}>
              <form action={openNotification}>
                <button name="id" value={n.id} className="flex w-full items-start gap-3 px-5 py-3.5 text-start hover:bg-brand-soft/40">
                  <span className={`mt-2 size-2 shrink-0 rounded-full ${n.read_at ? "" : "bg-brand"}`}>{!n.read_at && <span className="sr-only">{t.notifications.unread}</span>}</span>
                  <span className="min-w-0 flex-1">
                    <span className={`block wrap-anywhere ${n.read_at ? "text-muted" : "font-semibold"}`}>
                      {fill(t.notifications.text[n.kind], n.payload as Record<string, string | null>)}
                    </span>
                    <time className="text-sm text-muted" dateTime={n.created_at}>{f.time(n.created_at)}</time>
                  </span>
                </button>
              </form>
            </li>
          ))}
        </ul>
      ) : <Empty>{t.notifications.empty}</Empty>}
    </>
  );
}
