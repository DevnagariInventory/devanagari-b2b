"use client";

import { useState } from "react";

/**
 * Shows one panel at a time. The panels are rendered on the server and passed in.
 * On phones the tabs share one row as a switch, using the `short` names.
 */
export default function Tabs({ tabs }: { tabs: { label: string; short: string; content: React.ReactNode }[] }) {
  const [open, setOpen] = useState(0);
  return (
    <section className="rounded-2xl border border-border bg-card p-3 shadow-sm sm:p-5">
      {/* More than three tabs take two rows on a phone. */}
      <div
        role="tablist"
        className={`mb-4 gap-1 rounded-xl bg-muted p-1 sm:flex sm:overflow-x-auto sm:rounded-none sm:border-b sm:border-border sm:bg-transparent sm:p-0 ${
          tabs.length > 3 ? "grid grid-cols-3" : "flex"
        }`}
      >
        {tabs.map((t, i) => (
          <button
            key={t.label}
            type="button"
            role="tab"
            aria-selected={i === open}
            aria-label={t.label}
            onClick={() => setOpen(i)}
            className={`flex-1 whitespace-nowrap rounded-lg px-2 py-2 text-base font-medium sm:flex-none sm:rounded-none sm:border-b-2 sm:px-4 sm:py-2.5 ${
              i === open
                ? "bg-card text-primary shadow-sm sm:border-primary sm:bg-transparent sm:shadow-none"
                : "text-muted-foreground hover:text-foreground sm:border-transparent"
            }`}
          >
            <span className="sm:hidden">{t.short}</span>
            <span className="hidden sm:inline">{t.label}</span>
          </button>
        ))}
      </div>
      <div role="tabpanel">{tabs[open].content}</div>
    </section>
  );
}
