import Link from "next/link";
import { Download } from "lucide-react";
import ChannelChart from "@/components/channels/ChannelChart";
import OrdersByDay from "@/components/channels/OrdersByDay";
import Tabs from "@/components/channels/Tabs";
import FitValue from "@/components/ui/FitValue";
import PageHeader, { outlineBtn, selectCls } from "@/components/ui/PageHeader";
import { getChannelReport } from "@/db/channels";
import { listOutstanding } from "@/db/payments";
import { requireAdmin } from "@/lib/auth/current";
import { addDays, bucketMoney, clampRange } from "@/lib/channel-math";
import { daysAgo, formatDate, fyStart, monthStart, today } from "@/lib/date";
import { formatINR } from "@/lib/format";
import { isValidDate } from "@/lib/validation-ops";

export const metadata = { title: "Sales Channels · Devanagari Prakashan" };
export const dynamic = "force-dynamic";

const head = "bg-muted text-sm uppercase tracking-wider text-muted-foreground";
const th = "whitespace-nowrap px-4 py-3 font-medium first:rounded-l-lg last:rounded-r-lg";
const row = "border-b border-border last:border-0";
const num = "whitespace-nowrap px-4 py-3 text-right tabular-nums";

const round2 = (n: number) => Math.round(n * 100) / 100;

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

const tones = {
  blue: "border-blue-200 bg-blue-50/60 dark:border-blue-500/20 dark:bg-blue-500/10",
  orange: "border-orange-200 bg-orange-50/60 dark:border-orange-500/20 dark:bg-orange-500/10",
  green: "border-emerald-300 bg-emerald-50 dark:border-emerald-500/30 dark:bg-emerald-500/10",
};

/** One of the three boxes: a title, the amount that reached the bank, and how it adds up. */
function Money({
  tone,
  title,
  amount,
  lines,
  children,
}: {
  tone: keyof typeof tones;
  title: string;
  amount: string;
  lines: { label: string; value: string }[];
  children?: React.ReactNode;
}) {
  return (
    <div className={`flex min-w-0 flex-col rounded-2xl border p-5 ${tones[tone]}`}>
      <h2 className="text-base font-semibold">{title}</h2>
      <div className="mt-1">
        <FitValue value={amount} max={36} />
      </div>
      <dl className="mt-4 space-y-2 border-t border-border pt-3">
        {lines.map((l) => (
          <div key={l.label} className="flex justify-between gap-3 text-base">
            <dt className="text-muted-foreground">{l.label}</dt>
            <dd className="whitespace-nowrap font-medium tabular-nums">{l.value}</dd>
          </div>
        ))}
      </dl>
      {children && <div className="mt-auto pt-3 text-sm">{children}</div>}
    </div>
  );
}

const Sign = ({ children }: { children: string }) => (
  <span aria-hidden className="self-center justify-self-center text-3xl font-light text-muted-foreground">
    {children}
  </span>
);

const Csv = ({ kind, query }: { kind: "days" | "books"; query: string }) => (
  <a href={`/channels/export?kind=${kind}&${query}`} className={`${outlineBtn} w-full justify-center sm:w-auto`}>
    <Download className="h-4 w-4" /> Download CSV
  </a>
);

export default async function ChannelsPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const [from, to] = clampRange(
    sp.from && isValidDate(sp.from) ? sp.from : monthStart(),
    sp.to && isValidDate(sp.to) ? sp.to : today()
  );
  const [r, outstanding] = await Promise.all([getChannelReport(from, to), listOutstanding()]);
  const { b2b, b2c } = r;
  const toCollect = round2(outstanding.reduce((s, i) => s + i.balance, 0));
  const chart = bucketMoney(r.daily);
  const query = `from=${from}&to=${to}`;

  const books = (
    <>
      {!r.problem && (
        <div className="mb-3 flex justify-end">
          <Csv kind="books" query={query} />
        </div>
      )}
      <ul className="space-y-2 sm:hidden">
        {r.books.map((b, i) => (
          <li key={i} className="rounded-xl border border-border p-3">
            <p className="font-semibold">{b.title}</p>
            {!b.inErp && <span className="mt-1 inline-block rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">website only</span>}
            <dl className="mt-2 grid grid-cols-3 gap-2 text-center">
              {[
                { label: "B2B", value: b.b2b },
                { label: "Website", value: b2c ? b.b2c : "—" },
                { label: "Total", value: b.total },
              ].map((c) => (
                <div key={c.label} className="rounded-lg bg-muted py-1.5">
                  <dt className="text-xs text-muted-foreground">{c.label}</dt>
                  <dd className="text-lg font-semibold tabular-nums">{c.value}</dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
        {r.books.length === 0 && <li className="py-10 text-center text-muted-foreground">No books sold in these dates.</li>}
      </ul>
      <div className="hidden overflow-x-auto sm:block">
        <table className="w-full min-w-[560px] text-left text-base">
          <thead>
            <tr className={head}>
              <th className={th}>Book</th>
              <th className={`${th} text-right`}>B2B copies</th>
              <th className={`${th} text-right`}>Website copies</th>
              <th className={`${th} text-right`}>Total</th>
            </tr>
          </thead>
          <tbody>
            {r.books.map((b, i) => (
              <tr key={i} className={row}>
                <td className="px-4 py-3 font-semibold">
                  {b.title}
                  {!b.inErp && <span className="ml-2 inline-block whitespace-nowrap rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">website only</span>}
                </td>
                <td className={num}>{b.b2b}</td>
                <td className={num}>{b2c ? b.b2c : "—"}</td>
                <td className={`${num} font-semibold`}>{b.total}</td>
              </tr>
            ))}
            {r.books.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-10 text-center text-muted-foreground">No books sold in these dates.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {r.books.some((b) => !b.inErp) && (
        <p className="mt-3 text-sm text-muted-foreground">
          &ldquo;Website only&rdquo; books are not in ERP.{" "}
          <Link href="/products/new" className="font-medium text-primary hover:underline">Add them to Products</Link> with the same
          ISBN or name.
        </p>
      )}
    </>
  );

  const byDay = r.days.length ? (
    <OrdersByDay days={r.days} action={<Csv kind="days" query={query} />} />
  ) : (
    <p className="py-16 text-center text-base text-muted-foreground">
      {r.problem ? "Website figures are not available." : "No website orders in these dates."}
    </p>
  );

  const graph =
    r.totalBank > 0 ? (
      <>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <p className="text-base text-muted-foreground">Money reaching the bank, by {chart.unit}</p>
          <div className="flex gap-4 text-sm text-muted-foreground">
            {[["B2B", "var(--viz-b2b)"], ["Website", "var(--viz-b2c)"]].map(([name, color]) => (
              <span key={name} className="flex items-center gap-2">
                <span className="h-3 w-3 rounded-sm" style={{ background: color }} />
                {name}
              </span>
            ))}
          </div>
        </div>
        <ChannelChart points={chart.points} unit={chart.unit} />
      </>
    ) : (
      <p className="py-16 text-center text-base text-muted-foreground">No money reached the bank in these dates.</p>
    );

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Finance" title="Sales Channels">
        {/* The key makes the date boxes follow when a quick range is clicked. */}
        <form key={query} className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:items-center">
          <input type="date" name="from" defaultValue={from} aria-label="From date" className={`${selectCls} min-w-0`} />
          <input type="date" name="to" defaultValue={to} aria-label="To date" className={`${selectCls} min-w-0`} />
          <button className="col-span-2 h-11 rounded-lg bg-primary px-5 text-base font-medium text-primary-foreground hover:opacity-90">Show</button>
        </form>
      </PageHeader>

      <nav aria-label="Quick date ranges" className="flex flex-wrap gap-2">
        {presets().map((p) => {
          const active = p.from === from && p.to === to;
          return (
            <Link
              key={p.label}
              href={`/channels?from=${p.from}&to=${p.to}`}
              aria-current={active ? "page" : undefined}
              className={`rounded-full border px-4 py-2 text-sm font-medium ${
                active ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card hover:bg-muted"
              }`}
            >
              {p.label}
            </Link>
          );
        })}
      </nav>

      {r.problem && (
        <p role="alert" className="rounded-lg bg-amber-500/10 px-4 py-3 text-base text-amber-700 dark:text-amber-400">
          Website (B2C) figures are missing: {r.problem} Only B2B figures are shown below.
        </p>
      )}

      <div>
        <p className="mb-3 text-base text-muted-foreground">
          Money received in the bank, {formatDate(from)} to {formatDate(to)}
        </p>
        <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto_minmax(0,1fr)]">
          <Money
            tone="blue"
            title="B2B (shops and institutes)"
            amount={formatINR(b2b.bank)}
            // Each type shows everything received from it; cash is then taken off, as it did not go to the bank.
            lines={[
              ...b2b.byType.map((t) => ({ label: t.label, value: formatINR(t.total) })),
              ...(b2b.cash > 0 ? [{ label: "Less received in cash", value: `− ${formatINR(b2b.cash)}` }] : []),
            ]}
          >
            <Link href="/receivables" className="font-medium text-primary hover:underline">
              Still to collect: {formatINR(toCollect)}
            </Link>
          </Money>

          <Sign>+</Sign>

          <Money
            tone="orange"
            title="Website (B2C)"
            amount={b2c ? formatINR(b2c.bank) : "—"}
            lines={
              b2c
                ? [
                    { label: `Sales (${b2c.orders.toLocaleString("en-IN")} orders)`, value: formatINR(b2c.sales) },
                    { label: `Less gateway fee ${r.feePercent}%`, value: `− ${formatINR(b2c.fee)}` },
                    ...(b2c.codPending > 0 ? [{ label: "Less COD not yet received", value: `− ${formatINR(b2c.codPending)}` }] : []),
                  ]
                : []
            }
          >
            {b2c && <p className="text-muted-foreground">Fee is an estimate. Change the % in Settings.</p>}
          </Money>

          <Sign>=</Sign>

          <Money
            tone="green"
            title="Total in bank"
            amount={formatINR(r.totalBank)}
            lines={[
              { label: "From B2B", value: formatINR(b2b.bank) },
              { label: "From website", value: b2c ? formatINR(b2c.bank) : "—" },
            ]}
          />
        </div>
      </div>

      <Tabs
        tabs={[
          { label: "Books sold", short: "Books", content: books },
          { label: "Website orders by day", short: "By day", content: byDay },
          { label: "Graph", short: "Graph", content: graph },
        ]}
      />
    </div>
  );
}
