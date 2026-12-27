import { and, between, count, countDistinct, desc, eq, sql } from "drizzle-orm";
import { db } from "./index";
import { invoiceItems, invoices, products } from "./schema";
import { MAX_RANGE_DAYS, bucketMoney, dailyMoney } from "../lib/channel-math";
import { daysAgo, monthStart, today } from "../lib/date";
import { fetchWebsiteSummary } from "../lib/website-summary";

const round2 = (n: number) => Math.round(n * 100) / 100;

/** What the website sold, for the cards that show B2B and website together. Null when it can't be read. */
export async function getWebsiteStats(range: { from: string; to: string } | null) {
  const t = today();
  // Without a range: everything, as far back as the website will answer (3 years; it opened in September 2026).
  const web = await fetchWebsiteSummary(range?.from ?? daysAgo(MAX_RANGE_DAYS - 1), range?.to ?? t);
  if (!web.ok) return null;
  const sales = (from: string, to: string) =>
    round2(web.days.filter((d) => d.date >= from && d.date <= to).reduce((s, d) => s + d.sales, 0));
  return {
    sales: round2(web.days.reduce((s, d) => s + d.sales, 0)),
    orders: web.days.reduce((s, d) => s + d.orders, 0),
    copies: web.books.reduce((s, b) => s + b.quantity, 0),
    todaysSales: sales(t, t),
    monthlySales: sales(monthStart(), t),
  };
}
export type WebsiteStats = NonNullable<Awaited<ReturnType<typeof getWebsiteStats>>>;

/** The B2B figures on the dashboard. With a range (inclusive, yyyy-mm-dd), sales cover only invoices dated in it. */
export async function getDashboard(range: { from: string; to: string } | null = null) {
  const t = today();
  const inRange = range ? between(invoices.date, range.from, range.to) : undefined;
  // Without a range the trend shows the last 14 days.
  const trend = range ?? { from: daysAgo(13), to: t };

  const [[sales], [{ n: copiesSold }], [{ n: productCount }], [{ n: lowStock }], trendRows, topRows] =
    await Promise.all([
      db
        .select({
          revenue: sql<number>`coalesce(sum(${invoices.total}), 0)`.mapWith(Number),
          orders: count(),
          buyers: countDistinct(invoices.customerId),
          todays: sql<number>`coalesce(sum(case when ${invoices.date} = ${t} then ${invoices.total} end), 0)`.mapWith(Number),
          monthly: sql<number>`coalesce(sum(case when ${invoices.date} >= ${monthStart()} and ${invoices.date} <= ${t} then ${invoices.total} end), 0)`.mapWith(Number),
        })
        .from(invoices)
        .where(inRange),
      db
        .select({ n: sql<number>`coalesce(sum(${invoiceItems.quantity}), 0)`.mapWith(Number) })
        .from(invoiceItems)
        .innerJoin(invoices, eq(invoices.id, invoiceItems.invoiceId))
        .where(inRange),
      db.select({ n: count() }).from(products),
      db
        .select({ n: count() })
        .from(products)
        .where(and(eq(products.status, "active"), sql`${products.stock} <= ${products.lowStockAt}`)),
      // Days with no sales are filled in below so the line has no gaps.
      db
        .select({ date: invoices.date, total: sql<number>`sum(${invoices.total})`.mapWith(Number) })
        .from(invoices)
        .where(between(invoices.date, trend.from, trend.to))
        .groupBy(invoices.date),
      db
        .select({
          id: products.id,
          title: products.name,
          units: sql<number>`sum(${invoiceItems.quantity})`.mapWith(Number),
          revenue: sql<number>`sum(${invoiceItems.lineTotal})`.mapWith(Number),
        })
        .from(invoiceItems)
        .innerJoin(invoices, eq(invoices.id, invoiceItems.invoiceId))
        .innerJoin(products, eq(products.id, invoiceItems.productId))
        .where(inRange)
        .groupBy(products.id)
        .orderBy(desc(sql`sum(${invoiceItems.quantity})`))
        .limit(5),
    ]);

  // One point per day; long ranges are grouped into weeks or months, as on the Sales Channels graph.
  const { unit, points } = bucketMoney(
    dailyMoney(trend.from, trend.to, trendRows.map((r) => ({ date: r.date, bank: r.total })), [], 0)
  );
  const salesTrend = { unit, points: points.map((p) => ({ date: p.date, sales: p.b2b })) };

  const topSellingBooks = topRows.map((r) => ({ ...r, revenue: round2(r.revenue) }));

  return {
    stats: {
      todaysSales: round2(sales.todays),
      monthlySales: round2(sales.monthly),
      totalRevenue: round2(sales.revenue),
      totalOrders: sales.orders,
      buyers: sales.buyers,
      copiesSold,
      products: productCount,
      lowStock,
      avgOrder: sales.orders ? round2(sales.revenue / sales.orders) : 0,
    },
    salesTrend,
    topSellingBooks,
  };
}
export type DashboardStats = Awaited<ReturnType<typeof getDashboard>>["stats"];
