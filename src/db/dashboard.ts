import { and, between, count, countDistinct, desc, eq, sql } from "drizzle-orm";
import { db } from "./index";
import { customers, invoiceItems, invoices, products } from "./schema";
import { bucketMoney, dailyMoney } from "../lib/channel-math";
import { daysAgo, today } from "../lib/date";

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Everything on the dashboard. With a range (inclusive, yyyy-mm-dd), sales figures cover only invoices dated in it. */
export async function getDashboard(range: { from: string; to: string } | null = null) {
  const t = today();
  const monthStart = t.slice(0, 8) + "01";
  const inRange = range ? between(invoices.date, range.from, range.to) : undefined;
  // Without a range the trend shows the last 14 days.
  const trend = range ?? { from: daysAgo(13), to: t };

  const [[sales], [{ n: copiesSold }], [{ n: customerCount }], [{ n: productCount }], [{ n: lowStock }], trendRows, topRows] =
    await Promise.all([
      db
        .select({
          revenue: sql<number>`coalesce(sum(${invoices.total}), 0)`.mapWith(Number),
          orders: count(),
          buyers: countDistinct(invoices.customerId),
          todays: sql<number>`coalesce(sum(case when ${invoices.date} = ${t} then ${invoices.total} end), 0)`.mapWith(Number),
          monthly: sql<number>`coalesce(sum(case when ${invoices.date} >= ${monthStart} and ${invoices.date} <= ${t} then ${invoices.total} end), 0)`.mapWith(Number),
        })
        .from(invoices)
        .where(inRange),
      db
        .select({ n: sql<number>`coalesce(sum(${invoiceItems.quantity}), 0)`.mapWith(Number) })
        .from(invoiceItems)
        .innerJoin(invoices, eq(invoices.id, invoiceItems.invoiceId))
        .where(inRange),
      db.select({ n: count() }).from(customers),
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
      customers: customerCount,
      products: productCount,
      lowStock,
      avgOrder: sales.orders ? round2(sales.revenue / sales.orders) : 0,
    },
    salesTrend,
    topSellingBooks,
  };
}
