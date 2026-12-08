import { BookOpen, Coins, Download, IndianRupee, Wallet } from "lucide-react";
import StatCard from "@/components/dashboard/StatCard";
import PageHeader, { outlineBtn, primaryBtn, selectCls } from "@/components/ui/PageHeader";
import { getAuthorStatement } from "@/db/royalty";
import { requireAuthor } from "@/lib/auth/current";
import { formatDate } from "@/lib/date";
import { formatINR } from "@/lib/format";
import { cap } from "@/lib/labels";
import type { RoyaltyTerm } from "@/lib/royalty-math";
import { statementRange } from "@/lib/statement-range";

export const metadata = { title: "My Royalty · Devanagari Prakashan" };
export const dynamic = "force-dynamic";

/** What the author is told about their rate. The publisher's cost per copy is deliberately left out. */
const basis = (t: RoyaltyTerm) =>
  t.method === "fixed" ? `${formatINR(t.value)} per copy` : `${t.value}% of ${t.method === "profit" ? "profit" : "MRP"}`;

const monthLabel = (m: string) =>
  new Date(`${m}-01T00:00:00`).toLocaleDateString("en-IN", { month: "short", year: "numeric" });

function Section({ title, head, rows, empty }: { title: string; head: string[]; rows: React.ReactNode[][]; empty: string }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
      <h2 className="mb-3 px-1 text-lg font-semibold">{title}</h2>
      {rows.length === 0 ? (
        <p className="px-1 py-6 text-center text-muted-foreground">{empty}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="rtable w-full text-left text-base">
            <thead>
              <tr className="bg-muted text-sm uppercase tracking-wider text-muted-foreground">
                {head.map((h) => (
                  <th key={h} className="whitespace-nowrap px-4 py-3 font-medium first:rounded-l-lg last:rounded-r-lg">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i} className="border-b border-border sm:last:border-0">
                  {r.map((cell, j) => (
                    <td key={j} className={`px-4 py-3 ${j === 0 ? "font-semibold" : ""}`}>{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default async function MyRoyaltyPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  const user = await requireAuthor();
  const sp = await searchParams;
  const { from, to } = statementRange(sp.from, sp.to);
  // Whose statement this is comes only from the signed-in account, never from the address bar.
  const statement = user.authorId === null ? null : await getAuthorStatement(user.authorId, from, to);

  if (!statement) {
    return (
      <div className="rounded-2xl border border-border bg-card p-8 text-center shadow-sm">
        <h1 className="text-xl font-semibold">No author is linked to this login yet</h1>
        <p className="mt-2 text-muted-foreground">Please ask Devanagari Prakashan to link your account.</p>
      </div>
    );
  }

  const { author, books, ledger, payments, soldByBook } = statement;

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="My royalty" title={author.name}>
        <form key={`${from}_${to}`} className="flex flex-wrap items-center gap-2">
          <input type="date" name="from" defaultValue={from} aria-label="From date" className={selectCls} />
          <input type="date" name="to" defaultValue={to} aria-label="To date" className={selectCls} />
          <button type="submit" className={outlineBtn}>Show</button>
        </form>
        <a href={`/my-royalty/pdf?from=${from}&to=${to}`} className={primaryBtn}>
          <Download className="h-5 w-5" />
          Statement PDF
        </a>
      </PageHeader>

      <p className="text-base text-muted-foreground">
        {formatDate(from)} to {formatDate(to)}
      </p>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Copies sold" value={ledger.totals.netSold.toLocaleString("en-IN")} icon={BookOpen} tone="purple" hint="After returns" />
        <StatCard label="Royalty earned" value={formatINR(ledger.totals.earned)} icon={Coins} tone="blue" hint="In these dates" />
        <StatCard label="Paid to you" value={formatINR(ledger.totals.paid)} icon={Wallet} tone="green" hint="In these dates" />
        <StatCard
          label={ledger.balance < 0 ? "Paid in advance" : "Still to receive"}
          value={formatINR(Math.abs(ledger.balance))}
          icon={IndianRupee}
          tone="amber"
          hint={`As on ${formatDate(to)}, including earlier dues`}
        />
      </div>

      <Section
        title="My books"
        head={["Book", "MRP", "Royalty", "Copies sold"]}
        empty="No books are linked to your name yet."
        rows={books.map((b) => [b.name, formatINR(b.mrp), basis(b.term), soldByBook.get(b.id) ?? 0])}
      />

      <Section
        title="Month by month"
        head={["Month", "Copies sold", "Earned", "Paid", "Balance"]}
        empty="Nothing in these dates."
        rows={ledger.months.map((m) => [
          monthLabel(m.month), m.netSold, formatINR(m.earned), formatINR(m.paid), formatINR(m.balance),
        ])}
      />

      <Section
        title="Payments to you"
        head={["Date", "Mode", "Reference", "Amount"]}
        empty="No payments in these dates."
        rows={payments.map((p) => [formatDate(p.date), cap(p.mode), p.reference || "-", formatINR(p.amount)])}
      />
    </div>
  );
}
