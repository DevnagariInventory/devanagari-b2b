import { Suspense } from "react";
import Link from "next/link";
import { IndianRupee, Users, BookOpen, TrendingUp, ShoppingCart, AlertTriangle, Package } from "lucide-react";
import StatCard from "@/components/dashboard/StatCard";
import CollectionSummary from "@/components/dashboard/CollectionSummary";
import SalesTrend from "@/components/dashboard/SalesTrend";
import TopSellingBooks from "@/components/dashboard/TopSellingBooks";
import { DateRangeForm, QuickRanges } from "@/components/ui/DateFilter";
import { getDashboard } from "@/db/dashboard";
import { clampRange } from "@/lib/channel-math";
import { formatDate, monthStart, today } from "@/lib/date";
import { formatINR } from "@/lib/format";
import { requireUser } from "@/lib/auth/current";
import { isValidDate } from "@/lib/validation-ops";

export const dynamic = "force-dynamic";

const usable = (d?: string) => (d && isValidDate(d) && d >= "2000-01-01" && d <= "2100-12-31" ? d : undefined);

/** The dates asked for in the address bar, or null when no filter is on. One date alone fills in the other. */
function readRange(sp: { from?: string; to?: string }) {
  const a = usable(sp.from);
  const b = usable(sp.to);
  if (!a && !b) return null;
  const [from, to] = clampRange(a ?? monthStart(b), b ?? today());
  return { from, to };
}

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  const user = await requireUser();
  const range = readRange(await searchParams);
  const { stats, salesTrend, topSellingBooks } = await getDashboard(range);
  const period = !range
    ? undefined
    : range.from === range.to
      ? formatDate(range.from)
      : `${formatDate(range.from)} to ${formatDate(range.to)}`;
  // Counts the filter does not change are marked, so they are not read as belonging to the chosen dates.
  const now = range ? "In all, as of now" : undefined;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-medium uppercase tracking-[0.15em] text-muted-foreground">Overview</p>
          <h1 className="mt-1 text-2xl font-semibold sm:text-3xl">Dashboard</h1>
        </div>
        <Link
          href="/invoices/new"
          className="flex h-11 items-center gap-2 rounded-lg bg-primary px-5 text-base font-medium text-primary-foreground shadow-sm transition-opacity hover:opacity-90"
        >
          <IndianRupee className="h-5 w-5" />
          New Invoice
        </Link>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <QuickRanges path="/" from={range?.from} to={range?.to} withAll />
        <DateRangeForm from={range?.from} to={range?.to} />
      </div>
      {period && <p className="text-base text-muted-foreground">Showing {period}</p>}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {range ? (
          <>
            <StatCard label="Sales" value={formatINR(stats.totalRevenue)} icon={IndianRupee} tone="blue" />
            <StatCard label="Orders" value={String(stats.totalOrders)} icon={ShoppingCart} tone="green" />
            <StatCard label="Copies Sold" value={stats.copiesSold.toLocaleString("en-IN")} icon={Package} tone="purple" />
            <StatCard label="Customers Billed" value={String(stats.buyers)} icon={Users} tone="amber" />
          </>
        ) : (
          <>
            <StatCard label="Today's Sales" value={formatINR(stats.todaysSales)} icon={TrendingUp} tone="blue" />
            <StatCard label="Monthly Sales" value={formatINR(stats.monthlySales)} icon={IndianRupee} tone="green" />
            <StatCard label="Total Revenue" value={formatINR(stats.totalRevenue)} icon={TrendingUp} tone="purple" />
            <StatCard label="Total Orders" value={String(stats.totalOrders)} icon={ShoppingCart} tone="amber" />
          </>
        )}
        <StatCard label="Customers" value={String(stats.customers)} icon={Users} tone="blue" hint={now} />
        <StatCard label="Products" value={String(stats.products)} icon={BookOpen} tone="green" hint={now} />
        <StatCard
          label="Low Stock"
          value={String(stats.lowStock)}
          icon={AlertTriangle}
          tone="amber"
          hint={stats.lowStock === 0 ? "All good" : "Needs restocking"}
        />
        <StatCard label="Avg Order" value={formatINR(stats.avgOrder)} icon={TrendingUp} tone="purple" />
      </div>

      {user.role === "admin" && (
        // Loaded on its own, so a slow website never holds up the rest of the dashboard.
        <Suspense key={period} fallback={<p className="text-base text-muted-foreground">Loading collection…</p>}>
          <CollectionSummary range={range} />
        </Suspense>
      )}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_452px]">
        <SalesTrend data={salesTrend.points} unit={salesTrend.unit} period={period ?? "Last 14 days"} />
        <TopSellingBooks books={topSellingBooks} period={period} />
      </div>
    </div>
  );
}
