import Link from "next/link";
import { selectCls } from "@/components/ui/PageHeader";
import { addDays } from "@/lib/channel-math";
import { daysAgo, fyStart, monthStart, today } from "@/lib/date";

function presets() {
  const t = today();
  const lastMonthEnd = addDays(monthStart(), -1);
  return [
    { label: "Today", from: t, to: t },
    { label: "7 days", from: daysAgo(6), to: t },
    { label: "This month", from: monthStart(), to: t },
    { label: "Last month", from: monthStart(lastMonthEnd), to: lastMonthEnd },
    { label: "This year", from: fyStart(), to: t },
  ];
}

/** From and To boxes; "Show" reloads the same page with ?from=&to=. */
export function DateRangeForm({ from = "", to = "" }: { from?: string; to?: string }) {
  return (
    // The key makes the date boxes follow when a quick range is clicked.
    <form key={`${from}_${to}`} className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:items-center">
      <input type="date" name="from" defaultValue={from} aria-label="From date" className={`${selectCls} min-w-0`} />
      <input type="date" name="to" defaultValue={to} aria-label="To date" className={`${selectCls} min-w-0`} />
      <button className="col-span-2 h-11 rounded-lg bg-primary px-5 text-base font-medium text-primary-foreground hover:opacity-90">Show</button>
    </form>
  );
}

/** Today, 7 days, This month... `withAll` adds a first button that removes the filter. */
export function QuickRanges({ path, from, to, withAll }: { path: string; from?: string; to?: string; withAll?: boolean }) {
  const pills = [
    ...(withAll ? [{ label: "All", href: path, active: !from }] : []),
    ...presets().map((p) => ({
      label: p.label,
      href: `${path}?from=${p.from}&to=${p.to}`,
      active: p.from === from && p.to === to,
    })),
  ];
  return (
    <nav aria-label="Quick date ranges" className="flex flex-wrap gap-2">
      {pills.map((p) => (
        <Link
          key={p.label}
          href={p.href}
          aria-current={p.active ? "page" : undefined}
          className={`rounded-full border px-4 py-2 text-sm font-medium ${
            p.active ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card hover:bg-muted"
          }`}
        >
          {p.label}
        </Link>
      ))}
    </nav>
  );
}
