import { BookOpen, Coins, Download, Globe, IndianRupee, Store, Wallet } from "lucide-react";
import Tabs from "@/components/channels/Tabs";
import StatCard from "@/components/dashboard/StatCard";
import PageHeader, { outlineBtn, primaryBtn, selectCls } from "@/components/ui/PageHeader";
import { getAuthorHistory } from "@/db/author-history";
import { getAuthorStatement, type AuthorStatement } from "@/db/royalty";
import { after } from "next/server";
import { syncWebsiteIfStale } from "@/db/website-sync";
import { requireAuthor } from "@/lib/auth/current";
import { formatDate, today } from "@/lib/date";
import { formatINR } from "@/lib/format";
import { cap } from "@/lib/labels";
import { publicTermLabel } from "@/lib/royalty-math";
import { statementPeriods, statementRange } from "@/lib/statement-range";
import { ENTRY_LABEL } from "@/lib/validation-ops";

export const metadata = { title: "My Royalty · Devanagari Prakashan" };
export const dynamic = "force-dynamic";

const num = (n: number) => n.toLocaleString("en-IN");
const pdfHref = (from: string, to: string) => `/my-royalty/pdf?from=${from}&to=${to}`;
const monthLabel = (m: string) =>
  new Date(`${m}-01T00:00:00`).toLocaleDateString("en-IN", { month: "short", year: "numeric" });

function Section({
  title, note, head, rows, empty,
}: {
  title: string;
  note?: string;
  head: string[];
  rows: React.ReactNode[][];
  empty: string;
}) {
  return (
    <div>
      <h2 className="px-1 text-lg font-semibold">{title}</h2>
      {note && <p className="px-1 text-sm text-muted-foreground">{note}</p>}
      {rows.length === 0 ? (
        <p className="px-1 py-6 text-center text-muted-foreground">{empty}</p>
      ) : (
        <div className="mt-3 overflow-x-auto">
          <table className="rtable w-full text-left text-base">
            <thead>
              <tr className="bg-muted text-sm uppercase tracking-wider text-muted-foreground">
                {head.map((h) => (
                  <th key={h} className="whitespace-nowrap px-3 py-3 font-medium first:rounded-l-lg last:rounded-r-lg">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i} className="border-b border-border sm:last:border-0">
                  {r.map((cell, j) => (
                    <td key={j} className={`px-3 py-3 ${j === 0 ? "font-semibold" : ""}`}>{cell}</td>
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

function Books({ s }: { s: AuthorStatement }) {
  return (
    <div className="space-y-8">
      <Section
        title="Royalty on each book"
        note="As per your agreement: a % of MRP, a % of profit, or a fixed amount for every copy sold."
        head={["Book", "MRP", "Royalty", "Copies sold", "Earned"]}
        empty="No books are linked to your name yet."
        rows={s.books.map((b) => [
          b.name, formatINR(b.mrp), publicTermLabel(b.term), num(s.soldByBook.get(b.id) ?? 0), formatINR(s.earnedByBook.get(b.id) ?? 0),
        ])}
      />
      {s.termChanges.length > 0 && (
        <Section
          title="Changes in royalty terms"
          head={["Book", "For sales from", "Royalty"]}
          empty=""
          rows={s.termChanges.map((t) => [t.book, formatDate(t.from), t.label])}
        />
      )}
    </div>
  );
}

function Printing({ s }: { s: AuthorStatement }) {
  const printed = s.editions.reduce((n, e) => n + e.printed, 0);
  const received = s.editions.reduce((n, e) => n + e.received, 0);
  return (
    <div className="space-y-8">
      <p className="rounded-xl bg-muted px-4 py-3 text-base">
        From the beginning until today: <b>{num(printed)}</b> copies sent to print, <b>{num(received)}</b> received.
        {s.otherInward !== 0 && ` ${num(s.otherInward)} more were added to stock without a print order.`}
      </p>
      <Section
        title="Edition-wise printing"
        head={["Book", "Edition", "Printed", "Received"]}
        empty="No print orders yet."
        rows={s.editions.map((e) => [e.book, e.edition || "Not recorded", num(e.printed), num(e.received)])}
      />
      {s.printRuns.length > 0 && (
        <Section
          title="Each print order"
          head={["Order", "Book", "Edition", "Ordered", "Copies", "Received", "Status"]}
          empty=""
          rows={[...s.printRuns].reverse().map((r) => [
            r.number, r.book, r.edition || "-", formatDate(r.orderDate), num(r.quantity),
            r.status === "received" ? `${num(r.received)} on ${formatDate(r.receivedDate)}` : "-", cap(r.status),
          ])}
        />
      )}
    </div>
  );
}

function Sales({ s }: { s: AuthorStatement }) {
  return (
    <div className="space-y-8">
      <Section
        title="Where your books went"
        note="Copies sent in these dates."
        head={["Book", "Distributors", "Retailers", "Coaching", "Other shops", "Online", "Direct"]}
        empty="No books are linked to your name yet."
        rows={s.channels.map((c) => [
          c.book, num(c.distributor), num(c.retailer), num(c.coaching), num(c.otherShop), num(c.online), num(c.directSale),
        ])}
      />
      <Section
        title="Actual sales and returns"
        note="Royalty is paid on net sales: copies sent minus copies returned."
        head={["Book", "Sent", "Returned", "Net sold"]}
        empty="No books are linked to your name yet."
        rows={s.channels.map((c) => [c.book, num(c.sent), num(c.returned), num(c.net)])}
      />
    </div>
  );
}

function Giveaways({ s }: { s: AuthorStatement }) {
  const total = (type: string) => s.giveaways.filter((g) => g.type === type).reduce((n, g) => n + g.quantity, 0);
  return (
    <Section
      title="Free and specimen copies"
      note={`No royalty is due on these. In these dates: ${num(total("free"))} free, ${num(total("specimen"))} specimen, ${num(total("damaged"))} damaged.`}
      head={["Date", "Book", "Type", "Copies"]}
      empty="No free, specimen or damaged copies in these dates."
      rows={[...s.giveaways].reverse().map((g) => [formatDate(g.date), g.book, ENTRY_LABEL[g.type], num(g.quantity)])}
    />
  );
}

function Statements({ s }: { s: AuthorStatement }) {
  const { months, years } = statementPeriods(s.firstDate, today());
  const chip = "flex h-10 items-center gap-2 rounded-lg border border-border px-3 text-base hover:border-primary hover:text-primary";
  const group = (title: string, items: { label: string; from: string; to: string }[]) => (
    <div>
      <h2 className="px-1 text-lg font-semibold">{title}</h2>
      <div className="mt-3 flex flex-wrap gap-2">
        {items.map((p) => (
          <a key={p.from} href={pdfHref(p.from, p.to)} className={chip}>
            <Download className="h-4 w-4" />
            {p.label}
          </a>
        ))}
      </div>
    </div>
  );
  return (
    <div className="space-y-8">
      {group("Annual statements (April to March)", years)}
      {group("Monthly statements", months)}
      <Section
        title="Month by month"
        head={["Month", "Copies sold", "Earned", "Paid", "Balance"]}
        empty="Nothing in these dates."
        rows={s.ledger.months.map((m) => [
          monthLabel(m.month), num(m.netSold), formatINR(m.earned), formatINR(m.paid), formatINR(m.balance),
        ])}
      />
      <Section
        title="Payments to you"
        head={["Date", "Mode", "Reference", "Amount"]}
        empty="No payments in these dates."
        rows={s.payments.map((p) => [formatDate(p.date), cap(p.mode), p.reference || "-", formatINR(p.amount)])}
      />
    </div>
  );
}

export default async function MyRoyaltyPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  const user = await requireAuthor();
  const sp = await searchParams;
  const { from, to } = statementRange(sp.from, sp.to);
  after(syncWebsiteIfStale); // at most once an hour, after the page is sent; the page never waits for the website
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

  const { author, books, ledger } = statement;
  const history = await getAuthorHistory(author.id, books, from, to);

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="My royalty" title={author.name}>
        <form key={`${from}_${to}`} className="flex flex-wrap items-center gap-2">
          <input type="date" name="from" defaultValue={from} aria-label="From date" className={selectCls} />
          <input type="date" name="to" defaultValue={to} aria-label="To date" className={selectCls} />
          <button type="submit" className={outlineBtn}>Show</button>
        </form>
        <a href={pdfHref(from, to)} className={primaryBtn}>
          <Download className="h-5 w-5" />
          Statement PDF
        </a>
      </PageHeader>

      <p className="text-base text-muted-foreground">
        {formatDate(from)} to {formatDate(to)}
      </p>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Copies sold" value={num(ledger.totals.netSold)} icon={BookOpen} tone="purple" hint="After returns" />
        <StatCard label="Royalty earned" value={formatINR(ledger.totals.earned)} icon={Coins} tone="blue" hint={`In these dates. Total till now: ${formatINR(statement.lifetime.earned)}`} />
        <StatCard label="Royalty paid" value={formatINR(ledger.totals.paid)} icon={Wallet} tone="green" hint={`In these dates. Total till now: ${formatINR(statement.lifetime.paid)}`} />
        <StatCard
          label={ledger.balance < 0 ? "Paid in advance" : "Royalty due"}
          value={formatINR(Math.abs(ledger.balance))}
          icon={IndianRupee}
          tone="amber"
          hint={`As on ${formatDate(to)}, including earlier dues`}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Online copies sold" value={num(statement.online.copies)} icon={Globe} tone="blue" hint="Website and online, after returns" />
        <StatCard label="Online royalty" value={formatINR(statement.online.earned)} icon={Coins} tone="blue" hint="In these dates" />
        <StatCard label="Offline copies sold" value={num(statement.offline.copies)} icon={Store} tone="purple" hint="Distributors, shops and direct, after returns" />
        <StatCard label="Offline royalty" value={formatINR(statement.offline.earned)} icon={Coins} tone="purple" hint="In these dates" />
      </div>

      <Tabs
        tabs={[
          { label: "My books", short: "Books", content: <Books s={statement} /> },
          { label: "Printing", short: "Printing", content: <Printing s={statement} /> },
          { label: "Sales & returns", short: "Sales", content: <Sales s={statement} /> },
          { label: "Free & specimen", short: "Free", content: <Giveaways s={statement} /> },
          { label: "Statements", short: "Statements", content: <Statements s={statement} /> },
          {
            label: "History", short: "History",
            content: (
              <Section
                title="History of changes"
                note="Every copy that moved and every change to your royalty, prices and print orders in these dates. Newest first; change the dates above to see older ones."
                head={["When", "What changed"]}
                empty="No changes in these dates."
                rows={history.map((h) => [
                  <span key="d" className="whitespace-nowrap">{formatDate(h.date)}{h.time && `, ${h.time}`}</span>,
                  h.summary,
                ])}
              />
            ),
          },
        ]}
      />
    </div>
  );
}
