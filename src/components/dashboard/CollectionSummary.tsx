import Link from "next/link";
import { Globe, Landmark, Percent, Store } from "lucide-react";
import StatCard from "./StatCard";
import { getCollections } from "@/db/channels";
import { monthStart, today } from "@/lib/date";
import { formatINR } from "@/lib/format";

/** This month's money by channel. Admin only: render it behind a role check. */
export default async function CollectionSummary() {
  const r = await getCollections(monthStart(), today());
  const { b2b, b2c } = r;

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold">Collection this month</h2>
        <Link href="/channels" className="text-base font-medium text-primary hover:underline">
          B2B / B2C details
        </Link>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="B2B received" value={formatINR(b2b.total)} icon={Store} tone="blue" hint={`Bank ${formatINR(b2b.bank)}`} />
        <StatCard label="B2C sales" value={b2c ? formatINR(b2c.sales) : "—"} icon={Globe} tone="purple" hint={b2c ? `${b2c.orders} orders` : "Website not read"} />
        <StatCard label="B2C to bank" value={b2c ? formatINR(b2c.bank) : "—"} icon={Percent} tone="amber" hint={b2c ? `Fee ${formatINR(b2c.fee)}` : undefined} />
        <StatCard label="Total bank" value={formatINR(r.totalBank)} icon={Landmark} tone="green" hint={b2c ? "B2B + B2C" : "B2B only"} />
      </div>
      {r.problem && <p className="text-sm text-amber-700 dark:text-amber-400">{r.problem}</p>}
    </section>
  );
}
