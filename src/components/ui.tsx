import type { ComponentProps, ReactNode } from "react";

const styles = {
  primary: "bg-brand text-on-brand hover:brightness-110",
  quiet: "border border-line bg-surface text-ink hover:border-idle",
  plain: "text-brand hover:underline underline-offset-4",
  danger: "border border-danger/40 text-danger hover:bg-danger-soft",
};
export const button = (kind: keyof typeof styles = "primary", size: "md" | "sm" = "md") =>
  `inline-flex items-center justify-center gap-2 rounded-lg font-semibold whitespace-nowrap disabled:opacity-60 ${
    size === "sm" ? "min-h-9 text-sm" : "min-h-10.5"
  } ${kind === "plain" ? "" : size === "sm" ? "px-3" : "px-4"} ${styles[kind]}`;

export function PageHeader({ title, note, children }: { title: string; note?: ReactNode; children?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold wrap-anywhere">{title}</h1>
        {note && <p className="mt-0.5 text-muted">{note}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </header>
  );
}

export function Field({ label, hint, optional, children }: { label: string; hint?: string; optional?: string; children: ReactNode }) {
  return (
    <label className="block min-w-0">
      <span className="mb-1 block text-sm font-semibold">
        {label} {optional && <span className="font-normal text-muted">({optional})</span>}
      </span>
      {children}
      {hint && <span className="mt-1 block text-sm text-muted">{hint}</span>}
    </label>
  );
}

export const Select = (p: ComponentProps<"select">) => <select {...p} className={`field ${p.className ?? ""}`} />;

export const Empty = ({ children }: { children: ReactNode }) => (
  <p className="rounded-xl border border-dashed border-line px-5 py-10 text-center text-muted">{children}</p>
);

export function Avatar({ name }: { name: string }) {
  return (
    <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-soft font-display text-sm font-semibold text-brand">
      {name.trim().charAt(0).toUpperCase()}
    </span>
  );
}
