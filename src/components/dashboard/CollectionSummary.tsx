import Link from "next/link";
import { Globe, Landmark, Store, type LucideIcon } from "lucide-react";
import FitValue from "@/components/ui/FitValue";
import { getCollections } from "@/db/channels";
import { formatDate, monthStart, today } from "@/lib/date";
import { formatINR } from "@/lib/format";

const tones = {
  blue: {
    box: "border-blue-200 bg-gradient-to-br from-blue-50 to-card dark:border-blue-500/20 dark:from-blue-500/10",
    icon: "bg-blue-600 shadow-blue-600/30",
    label: "text-blue-700 dark:text-blue-300",
  },
  orange: {
    box: "border-orange-200 bg-gradient-to-br from-orange-50 to-card dark:border-orange-500/20 dark:from-orange-500/10",
    icon: "bg-orange-500 shadow-orange-500/30",
    label: "text-orange-700 dark:text-orange-300",
  },
  green: {
    box: "border-emerald-300 bg-gradient-to-br from-emerald-100/80 to-emerald-50 dark:border-emerald-500/30 dark:from-emerald-500/15 dark:to-emerald-500/5",
    icon: "bg-emerald-600 shadow-emerald-600/30",
    label: "text-emerald-700 dark:text-emerald-300",
  },
};

function Box({
  tone,
  title,
  icon: Icon,
  amount,
  lines,
  children,
}: {
  tone: keyof typeof tones;
  title: string;
  icon: LucideIcon;
  amount: string;
  lines: { label: string; value: string }[];
  children?: React.ReactNode;
}) {
  const t = tones[tone];
  return (
    <div className={`min-w-0 rounded-2xl border p-5 ${t.box}`}>
      <div className="flex items-center gap-3">
        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white shadow-md ${t.icon}`}>
          <Icon className="h-5 w-5" />
        </span>
        <h3 className={`text-sm font-semibold uppercase tracking-wider ${t.label}`}>{title}</h3>
      </div>
      <div className="mt-3">
        <FitValue value={amount} max={34} />
      </div>
      {children}
      <dl className="mt-3 space-y-1 text-sm">
        {lines.map((l) => (
          <div key={l.label} className="flex justify-between gap-3">
            <dt className="text-muted-foreground">{l.label}</dt>
            <dd className="whitespace-nowrap font-medium tabular-nums">{l.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

const Sign = ({ children }: { children: string }) => (
  <span aria-hidden className="hidden self-center text-3xl font-light text-muted-foreground lg:block">
    {children}
  </span>
);

/** Money in the bank by channel, for the chosen dates or else this month. Admin only: render it behind a role check. */
export default async function CollectionSummary({ range }: { range: { from: string; to: string } | null }) {
  const { from, to } = range ?? { from: monthStart(), to: today() };
  const r = await getCollections(from, to);
  const { b2b, b2c } = r;
  const b2bShare = r.totalBank > 0 ? Math.round((b2b.bank / r.totalBank) * 100) : 0;
  const webShare = r.totalBank > 0 ? 100 - b2bShare : 0;

  return (
    <section className="rounded-2xl border border-border bg-card p-5 shadow-sm">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">{range ? "Money in bank" : "Money in bank this month"}</h2>
          <p className="text-sm text-muted-foreground">
            {formatDate(from)} to {formatDate(to)}
          </p>
        </div>
        <Link href={`/channels?from=${from}&to=${to}`} className="rounded-lg border border-border px-4 py-2 text-sm font-medium text-primary hover:bg-muted">
          See details
        </Link>
      </div>

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto_minmax(0,1fr)]">
        <Box
          tone="blue"
          title="B2B"
          icon={Store}
          amount={formatINR(b2b.bank)}
          lines={[
            { label: "Received in all", value: formatINR(b2b.total) },
            { label: "Of which cash", value: formatINR(b2b.cash) },
          ]}
        />
        <Sign>+</Sign>
        <Box
          tone="orange"
          title="Website"
          icon={Globe}
          amount={b2c ? formatINR(b2c.bank) : "—"}
          lines={
            b2c
              ? [
                  { label: `Sales (${b2c.orders.toLocaleString("en-IN")} orders)`, value: formatINR(b2c.sales) },
                  { label: `Gateway fee ${r.feePercent}%`, value: `− ${formatINR(b2c.fee)}` },
                  ...(b2c.codPending > 0 ? [{ label: "COD not yet received", value: `− ${formatINR(b2c.codPending)}` }] : []),
                ]
              : []
          }
        />
        <Sign>=</Sign>
        <Box
          tone="green"
          title="Total bank"
          icon={Landmark}
          amount={formatINR(r.totalBank)}
          lines={[
            { label: "B2B share", value: `${b2bShare}%` },
            { label: "Website share", value: b2c ? `${webShare}%` : "—" },
          ]}
        >
          <div aria-hidden className="mt-2 flex h-2 gap-0.5 overflow-hidden rounded-full bg-card">
            {b2bShare > 0 && <div style={{ width: `${b2bShare}%`, background: "var(--viz-b2b)" }} />}
            {webShare > 0 && <div style={{ width: `${webShare}%`, background: "var(--viz-b2c)" }} />}
          </div>
        </Box>
      </div>

      {r.problem && <p className="mt-3 text-sm text-amber-700 dark:text-amber-400">Website figures are missing: {r.problem}</p>}
    </section>
  );
}
