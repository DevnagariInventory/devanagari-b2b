import { Globe, Landmark, Percent, Store } from "lucide-react";
import StatCard from "@/components/dashboard/StatCard";
import PageHeader, { selectCls } from "@/components/ui/PageHeader";
import { getChannelReport } from "@/db/channels";
import { requireAdmin } from "@/lib/auth/current";
import { formatDate, monthStart, today } from "@/lib/date";
import { formatINR } from "@/lib/format";
import { isValidDate } from "@/lib/validation-ops";

export const metadata = { title: "Sales Channels · Devanagari Prakashan" };
export const dynamic = "force-dynamic";

const card = "rounded-2xl border border-border bg-card p-4 shadow-sm";
const head = "bg-muted text-sm uppercase tracking-wider text-muted-foreground";
const th = "whitespace-nowrap px-4 py-3 font-medium first:rounded-l-lg last:rounded-r-lg";
const row = "border-b border-border last:border-0";
const num = "whitespace-nowrap px-4 py-3 text-right";

export default async function ChannelsPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  let from = sp.from && isValidDate(sp.from) ? sp.from : monthStart();
  let to = sp.to && isValidDate(sp.to) ? sp.to : today();
  if (from > to) [from, to] = [to, from];
  const r = await getChannelReport(from, to);
  const { b2b, b2c } = r;

  const b2cLines: [string, number, boolean?][] = b2c
    ? [
        ["Website sales (all orders)", b2c.sales],
        ["Paid online", b2c.online],
        [`Less payment gateway fee (${r.feePercent}%)`, -b2c.fee],
        ["Online money reaching the bank", b2c.onlineNet, true],
        ["Cash on Delivery collected", b2c.codReceived],
        ["B2C bank collection", b2c.bank, true],
        ["Cash on Delivery still to be collected", b2c.codPending],
      ]
    : [];

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Finance" title="Sales Channels">
        <form className="flex flex-wrap items-center gap-2">
          <input type="date" name="from" defaultValue={from} aria-label="From date" className={selectCls} />
          <input type="date" name="to" defaultValue={to} aria-label="To date" className={selectCls} />
          <button className="h-11 rounded-lg bg-primary px-5 text-base font-medium text-primary-foreground hover:opacity-90">Show</button>
        </form>
      </PageHeader>

      <p className="text-base text-muted-foreground">
        {formatDate(from)} to {formatDate(to)}
      </p>

      {r.problem && (
        <p role="alert" className="rounded-lg bg-amber-500/10 px-4 py-3 text-base text-amber-700 dark:text-amber-400">
          Website (B2C) figures are missing: {r.problem} Only B2B figures are shown below.
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="B2B received" value={formatINR(b2b.total)} icon={Store} tone="blue" />
        <StatCard label="B2C sales" value={b2c ? formatINR(b2c.sales) : "—"} icon={Globe} tone="purple" hint={b2c ? `${b2c.orders} orders` : undefined} />
        <StatCard label="Gateway fee" value={b2c ? formatINR(b2c.fee) : "—"} icon={Percent} tone="amber" hint={`${r.feePercent}%`} />
        <StatCard label="Total bank" value={formatINR(r.totalBank)} icon={Landmark} tone="green" hint={b2c ? "B2B + B2C" : "B2B only"} />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <section className={card}>
          <h2 className="mb-3 px-1 text-lg font-semibold">B2B collection</h2>
          <div className="overflow-x-auto">
            <table className="rtable w-full text-left text-base">
              <thead>
                <tr className={head}>
                  <th className={th}>Customer type</th>
                  <th className={`${th} text-right`}>Bank</th>
                  <th className={`${th} text-right`}>Cash</th>
                  <th className={`${th} text-right`}>Total</th>
                </tr>
              </thead>
              <tbody>
                {b2b.byType.map((t) => (
                  <tr key={t.type} className={row}>
                    <td className="whitespace-nowrap px-4 py-3">{t.label}</td>
                    <td className={num}>{formatINR(t.bank)}</td>
                    <td className={num}>{formatINR(t.cash)}</td>
                    <td className={`${num} font-semibold`}>{formatINR(t.total)}</td>
                  </tr>
                ))}
                <tr className="font-semibold">
                  <td className="px-4 py-3">Total</td>
                  <td className={num}>{formatINR(b2b.bank)}</td>
                  <td className={num}>{formatINR(b2b.cash)}</td>
                  <td className={num}>{formatINR(b2b.total)}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="mt-3 px-1 text-sm text-muted-foreground">
            Payments received in this period. Bank means UPI, bank transfer and cheque. Set each customer&apos;s type under Customers.
          </p>
        </section>

        <section className={card}>
          <h2 className="mb-3 px-1 text-lg font-semibold">B2C (website) collection</h2>
          {b2c ? (
            <>
              <dl className="px-1">
                {b2cLines.map(([label, value, strong]) => (
                  <div key={label} className={`flex justify-between gap-3 py-2 ${row} ${strong ? "font-semibold" : ""}`}>
                    <dt>{label}</dt>
                    <dd className="whitespace-nowrap">{value < 0 ? `− ${formatINR(-value)}` : formatINR(value)}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-3 px-1 text-sm text-muted-foreground">
                Counted by order date. The gateway fee is an estimate from the % in Settings; match it with the PayU settlement and
                bank statement. Courier charges on Cash on Delivery are not deducted.
              </p>
            </>
          ) : (
            <p className="px-1 py-6 text-base text-muted-foreground">No website figures.</p>
          )}
        </section>
      </div>

      <section className={card}>
        <h2 className="mb-3 px-1 text-lg font-semibold">Copies sold by book</h2>
        <div className="overflow-x-auto">
          <table className="rtable w-full min-w-[560px] text-left text-base">
            <thead>
              <tr className={head}>
                <th className={th}>Book</th>
                <th className={`${th} text-right`}>B2B</th>
                <th className={`${th} text-right`}>B2C website</th>
                <th className={`${th} text-right`}>Total</th>
              </tr>
            </thead>
            <tbody>
              {r.books.map((b, i) => (
                <tr key={i} className={row}>
                  <td className="px-4 py-3 font-semibold">
                    {b.title}
                    {!b.inErp && <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">website only</span>}
                  </td>
                  <td className={num}>{b.b2b}</td>
                  <td className={num}>{b2c ? b.b2c : "—"}</td>
                  <td className={`${num} font-semibold`}>{b.total}</td>
                </tr>
              ))}
              {r.books.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-4 py-10 text-center text-muted-foreground">No books sold in this period.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className={card}>
        <h2 className="mb-3 px-1 text-lg font-semibold">Website orders by day</h2>
        <div className="overflow-x-auto">
          <table className="rtable w-full min-w-[640px] text-left text-base">
            <thead>
              <tr className={head}>
                <th className={th}>Date</th>
                <th className={`${th} text-right`}>Orders</th>
                <th className={`${th} text-right`}>Copies</th>
                <th className={`${th} text-right`}>Sales</th>
                <th className={th}>Books sold</th>
              </tr>
            </thead>
            <tbody>
              {r.days.map((d) => (
                <tr key={d.date} className={`${row} align-top`}>
                  <td className="whitespace-nowrap px-4 py-3">{formatDate(d.date)}</td>
                  <td className={num}>{d.orders}</td>
                  <td className={num}>{d.copies}</td>
                  <td className={num}>{formatINR(d.sales)}</td>
                  <td className="px-4 py-3">
                    {d.books.map((b, i) => (
                      <div key={i}>
                        {b.title} × {b.quantity}
                      </div>
                    ))}
                  </td>
                </tr>
              ))}
              {r.days.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-muted-foreground">
                    {r.problem ? "Website figures are not available." : "No website orders in this period."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
