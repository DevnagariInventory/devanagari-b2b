import { AlertTriangle, BookOpen, IndianRupee, Package, ShoppingCart, TrendingUp, Users } from "lucide-react";
import StatCard from "@/components/dashboard/StatCard";
import { getWebsiteStats, type DashboardStats, type WebsiteStats } from "@/db/dashboard";
import { formatINR } from "@/lib/format";

type Range = { from: string; to: string } | null;
/** "hidden" is for staff, who are not shown the website's figures. */
type Web = WebsiteStats | "loading" | "missing" | "hidden";

const number = (n: number) => n.toLocaleString("en-IN");

/** One figure as total, B2B and website. Until the website has answered there is no total to show. */
function both(b2b: number, web: Web, key: keyof WebsiteStats, show: (n: number) => string) {
  if (web === "hidden") return { value: show(b2b), hint: "B2B" };
  const line = web === "loading" ? "Loading…" : web === "missing" ? "Not available" : show(web[key]);
  return {
    value: web === "loading" ? "…" : show(web === "missing" ? b2b : Math.round((b2b + web[key]) * 100) / 100),
    parts: [
      { label: "B2B", value: show(b2b) },
      { label: "Website", value: line },
    ],
  };
}

export function StatCards({ stats, web, range }: { stats: DashboardStats; web: Web; range: Range }) {
  const sales = both(stats.totalRevenue, web, "sales", formatINR);
  const orders = both(stats.totalOrders, web, "orders", number);
  const copies = both(stats.copiesSold, web, "copies", number);
  // Counts the filter does not change are marked, so they are not read as belonging to the chosen dates.
  const products = (
    <StatCard label="Products" value={String(stats.products)} icon={BookOpen} tone="green" hint={range ? "In all, as of now" : undefined} />
  );
  const lowStock = (
    <StatCard
      label="Low Stock"
      value={String(stats.lowStock)}
      icon={AlertTriangle}
      tone="amber"
      hint={stats.lowStock === 0 ? "All good" : "Needs restocking"}
    />
  );
  const avgOrder = <StatCard label="B2B Avg Order" value={formatINR(stats.avgOrder)} icon={TrendingUp} tone="purple" />;

  if (range) {
    return (
      <div className="space-y-4">
        <div className="grid gap-4 md:grid-cols-3">
          <StatCard label="Sales" {...sales} icon={IndianRupee} tone="blue" />
          <StatCard label="Orders" {...orders} icon={ShoppingCart} tone="green" />
          <StatCard label="Copies Sold" {...copies} icon={Package} tone="purple" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard label="B2B Customers Billed" value={String(stats.buyers)} icon={Users} tone="blue" />
          {products}
          {lowStock}
          {avgOrder}
        </div>
      </div>
    );
  }
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <StatCard label="Today's Sales" {...both(stats.todaysSales, web, "todaysSales", formatINR)} icon={TrendingUp} tone="blue" />
      <StatCard label="Monthly Sales" {...both(stats.monthlySales, web, "monthlySales", formatINR)} icon={IndianRupee} tone="green" />
      <StatCard label="Total Revenue" {...sales} icon={TrendingUp} tone="purple" />
      <StatCard label="Total Orders" {...orders} icon={ShoppingCart} tone="amber" />
      <StatCard label="Copies Sold" {...copies} icon={Package} tone="blue" />
      {products}
      {lowStock}
      {avgOrder}
    </div>
  );
}

/** The cards with the website's figures added. Admin only: render it behind a role check, inside Suspense. */
export async function StatCardsWithWebsite({ stats, range }: { stats: DashboardStats; range: Range }) {
  return <StatCards stats={stats} range={range} web={(await getWebsiteStats(range)) ?? "missing"} />;
}
