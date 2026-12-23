"use client";
import NextForm from "next/form";
import type { ReactNode } from "react";

/** GET form that applies choices as they are made; text applies on Enter. */
export function Filters({ action, children }: { action: string; children: ReactNode }) {
  return (
    <NextForm
      action={action}
      role="search"
      className="mb-5 grid grid-cols-2 items-end gap-3 sm:flex sm:flex-wrap sm:[&>label]:w-44"
      onChange={(e) => {
        const el = e.target as unknown as HTMLInputElement;
        if (el.type !== "search" && !(el.type === "date" && el.value && !el.validity.valid)) e.currentTarget.requestSubmit();
      }}
    >
      {children}
    </NextForm>
  );
}
