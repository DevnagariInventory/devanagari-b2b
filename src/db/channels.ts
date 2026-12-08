import { and, between, eq, isNotNull, sql } from "drizzle-orm";
import { db } from "./index";
import { bookEntries, company, customers, invoiceItems, invoices, payments, products } from "./schema";
import { b2cMoney, dailyMoney, mergeBookSales, webByDay } from "../lib/channel-math";
import { CUSTOMER_TYPES, customerTypeLabel } from "../lib/validation";
import { fetchWebsiteSummary } from "../lib/website-summary";

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Money received from shop, distributor and coaching customers in the period. Cash is kept apart from bank. */
async function b2bCollection(from: string, to: string) {
  const paid = await db
    .select({
      type: customers.type,
      mode: payments.mode,
      date: payments.date,
      total: sql<number>`sum(${payments.amount})`.mapWith(Number),
    })
    .from(payments)
    .innerJoin(invoices, eq(invoices.id, payments.invoiceId))
    .innerJoin(customers, eq(customers.id, invoices.customerId))
    .where(between(payments.date, from, to))
    .groupBy(customers.type, payments.mode, payments.date);

  const byType = [...CUSTOMER_TYPES.map((t) => t.value), "" as const]
    .map((type) => {
      const mine = paid.filter((p) => p.type === type);
      const cash = round2(mine.filter((p) => p.mode === "cash").reduce((s, p) => s + p.total, 0));
      const bank = round2(mine.filter((p) => p.mode !== "cash").reduce((s, p) => s + p.total, 0));
      return { type, label: customerTypeLabel(type), bank, cash, total: round2(bank + cash) };
    })
    // "Type not set" only matters when money actually sits there.
    .filter((r) => r.type !== "" || r.total !== 0);

  const sum = (key: "bank" | "cash" | "total") => round2(byType.reduce((s, r) => s + r[key], 0));
  const daily = paid.filter((p) => p.mode !== "cash").map((p) => ({ date: p.date, bank: p.total }));
  return { byType, daily, bank: sum("bank"), cash: sum("cash"), total: sum("total") };
}

async function feePercent() {
  const [c] = await db.select({ fee: company.gatewayFeePercent }).from(company).where(eq(company.id, 1));
  return c?.fee ?? 2;
}

/** B2B and B2C money for a period. `b2c` is null when the website can't be read, with the reason in `problem`. */
export async function getCollections(from: string, to: string) {
  const [b2b, percent, web] = await Promise.all([b2bCollection(from, to), feePercent(), fetchWebsiteSummary(from, to)]);
  const b2c = web.ok ? b2cMoney(web.days, percent) : null;
  return {
    b2b,
    b2c,
    feePercent: percent,
    totalBank: round2(b2b.bank + (b2c?.bank ?? 0)),
    problem: web.ok ? null : web.reason,
    web,
  };
}

/** Everything on the Sales Channels page. */
export async function getChannelReport(from: string, to: string) {
  const [money, books, sold, returned] = await Promise.all([
    getCollections(from, to),
    db.select({ id: products.id, name: products.name, isbn: products.isbn }).from(products),
    db
      .select({ productId: invoiceItems.productId, qty: sql<number>`sum(${invoiceItems.quantity})`.mapWith(Number) })
      .from(invoiceItems)
      .innerJoin(invoices, eq(invoices.id, invoiceItems.invoiceId))
      .where(between(invoices.date, from, to))
      .groupBy(invoiceItems.productId),
    // Copies that came back from shops (returns entered against an invoice).
    db
      .select({ productId: bookEntries.productId, qty: sql<number>`sum(${bookEntries.quantity})`.mapWith(Number) })
      .from(bookEntries)
      .where(and(eq(bookEntries.type, "return"), isNotNull(bookEntries.invoiceId), between(bookEntries.date, from, to)))
      .groupBy(bookEntries.productId),
  ]);

  const b2bQty = new Map(sold.map((r) => [r.productId, r.qty]));
  for (const r of returned) b2bQty.set(r.productId, (b2bQty.get(r.productId) ?? 0) - r.qty);
  const { web } = money;

  return {
    ...money,
    books: mergeBookSales(books, b2bQty, web.ok ? web.books : []),
    days: web.ok ? webByDay(web.days, web.books) : [],
    daily: dailyMoney(from, to, money.b2b.daily, web.ok ? web.days : [], money.feePercent),
  };
}
