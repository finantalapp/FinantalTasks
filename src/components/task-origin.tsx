"use client";
import { useState, type ReactNode } from "react";
import type { Database } from "@/lib/database.types";
import { useI18n } from "./i18n";

type Origin = Database["public"]["Enums"]["task_origin"];

/** Type of a new task. Fields that make no sense for the chosen type are not rendered, so they are not sent. */
export function OriginPicker({ options, initial, assignee, received, children }: {
  options: readonly Origin[]; initial: Origin; assignee: ReactNode; received: ReactNode; children: ReactNode;
}) {
  const { t } = useI18n();
  const [origin, setOrigin] = useState(initial);
  return (
    <>
      <fieldset>
        <legend className="mb-1 text-sm font-semibold">{t.tasks.origin}</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {options.map((o) => (
            <label key={o} className="cursor-pointer rounded-lg border border-line px-3 py-2 has-checked:border-brand has-checked:bg-brand-soft has-focus-visible:outline-2 has-focus-visible:outline-brand">
              <input type="radio" name="origin" value={o} checked={o === origin} onChange={() => setOrigin(o)} className="sr-only" />
              <span className={`block font-semibold ${o === origin ? "text-brand" : ""}`}>{t.origin[o]}</span>
              <span className="block text-sm text-muted">{t.tasks.originHelp[o]}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {children}
      <div className="grid gap-5 sm:grid-cols-2">
        {origin === "assigned" && assignee}
        {(origin === "assigned" || origin === "self") && received}
      </div>
    </>
  );
}
