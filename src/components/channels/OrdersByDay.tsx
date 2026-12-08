import type { webByDay } from "@/lib/channel-math";
import { formatINR } from "@/lib/format";

type Day = ReturnType<typeof webByDay>[number];

const SHOWN = 31; // older days are folded away

const part = (date: string, options: Intl.DateTimeFormatOptions) =>
  new Date(date + "T00:00:00Z").toLocaleDateString("en-GB", { ...options, timeZone: "UTC" });

function DayRow({ d, best, showYear }: { d: Day; best: number; showYear: boolean }) {
  return (
    <li className="grid gap-x-5 gap-y-3 rounded-2xl border border-border p-4 transition hover:border-orange-300 hover:bg-orange-50/40 dark:hover:border-orange-500/40 dark:hover:bg-orange-500/5 md:grid-cols-[4.5rem_minmax(0,15rem)_minmax(0,1fr)] md:items-center">
      <div className="flex items-baseline gap-2 md:flex-col md:items-center md:gap-0 md:rounded-xl md:bg-muted md:py-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{part(d.date, { weekday: "short" })}</span>
        <span className="text-2xl font-semibold leading-tight">{part(d.date, { day: "numeric" })}</span>
        <span className="text-sm text-muted-foreground">{part(d.date, { month: "short", ...(showYear && { year: "2-digit" }) })}</span>
      </div>

      <div className="min-w-0">
        <p className="text-xl font-semibold tabular-nums">{formatINR(d.sales)}</p>
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted">
          <div className="h-full rounded-full" style={{ width: `${best > 0 ? (d.sales / best) * 100 : 0}%`, background: "var(--viz-b2c)" }} />
        </div>
        <p className="mt-1.5 text-sm text-muted-foreground">
          {d.orders} order{d.orders === 1 ? "" : "s"} · {d.copies} cop{d.copies === 1 ? "y" : "ies"}
        </p>
      </div>

      <ul className="flex flex-wrap gap-2">
        {[...d.books]
          .sort((a, b) => b.quantity - a.quantity)
          .map((b, i) => (
            <li key={i} className="flex items-center gap-2 rounded-full border border-border bg-card py-1 pl-3 pr-1 text-sm">
              {b.title}
              <span className="rounded-full bg-orange-100 px-2.5 py-0.5 font-semibold tabular-nums text-orange-800 dark:bg-orange-500/20 dark:text-orange-200">
                {b.quantity}
              </span>
            </li>
          ))}
      </ul>
    </li>
  );
}

/** `days` arrive newest first. */
export default function OrdersByDay({ days, action }: { days: Day[]; action?: React.ReactNode }) {
  const best = Math.max(0, ...days.map((d) => d.sales));
  const showYear = days.length > 1 && days[0].date.slice(0, 4) !== days[days.length - 1].date.slice(0, 4);
  const totals = [
    { label: "Orders", value: days.reduce((s, d) => s + d.orders, 0).toLocaleString("en-IN") },
    { label: "Copies", value: days.reduce((s, d) => s + d.copies, 0).toLocaleString("en-IN") },
    { label: "Sales", value: formatINR(Math.round(days.reduce((s, d) => s + d.sales, 0) * 100) / 100) },
  ];
  const list = (items: Day[]) => (
    <ul className="space-y-2">
      {items.map((d) => (
        <DayRow key={d.date} d={d} best={best} showYear={showYear} />
      ))}
    </ul>
  );

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <dl className="flex flex-wrap gap-x-8 gap-y-2">
          {totals.map((t) => (
            <div key={t.label}>
              <dt className="text-sm text-muted-foreground">{t.label}</dt>
              <dd className="text-xl font-semibold tabular-nums">{t.value}</dd>
            </div>
          ))}
        </dl>
        {action}
      </div>
      {list(days.slice(0, SHOWN))}
      {days.length > SHOWN && (
        <details className="mt-2">
          <summary className="cursor-pointer rounded-lg py-2 text-center text-base font-medium text-primary hover:bg-muted">
            Show {days.length - SHOWN} older days
          </summary>
          <div className="mt-2">{list(days.slice(SHOWN))}</div>
        </details>
      )}
    </div>
  );
}
