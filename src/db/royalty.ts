import { and, asc, desc, eq, inArray, isNotNull, sql } from "drizzle-orm";
import { db } from "./index";
import {
  authors, bookEntries, customers, invoiceItems, invoices, printOrders, products, royaltyPayments, stockMovements,
} from "./schema";
import { buildLedger, perCopyRoyalty, soldQty, type Flow, type FlowKind } from "../lib/royalty-math";

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Invoice lines and non-invoice entries for these books: everything that earns (or takes back) royalty. */
async function loadSales(productIds: number[]) {
  if (productIds.length === 0) return { sold: [], entries: [] };
  const [sold, entries] = await Promise.all([
    db
      .select({
        productId: invoiceItems.productId,
        quantity: invoiceItems.quantity,
        date: invoices.date,
        invoiceId: invoices.id,
        number: invoices.number,
        customer: customers.name,
        city: customers.city,
      })
      .from(invoiceItems)
      .innerJoin(invoices, eq(invoices.id, invoiceItems.invoiceId))
      .innerJoin(customers, eq(customers.id, invoices.customerId))
      .where(inArray(invoiceItems.productId, productIds))
      .orderBy(asc(invoices.date), asc(invoices.id)),
    db
      .select()
      .from(bookEntries)
      .where(inArray(bookEntries.productId, productIds))
      .orderBy(asc(bookEntries.date), asc(bookEntries.id)),
  ]);
  return { sold, entries };
}

type Sales = Awaited<ReturnType<typeof loadSales>>;

function entryKind(e: Sales["entries"][number]): FlowKind {
  if (e.type === "return") return e.invoiceId === null ? "directReturn" : "b2bReturn";
  return e.type === "online" || e.type === "retail" ? "direct" : "free";
}

const salesFlows = ({ sold, entries }: Sales): Flow[] => [
  ...sold.map((s) => ({ productId: s.productId, date: s.date, kind: "b2b" as const, qty: s.quantity })),
  ...entries.map((e) => ({ productId: e.productId, date: e.date, kind: entryKind(e), qty: e.quantity })),
];

/** Per author: net copies sold by channel, royalty earned on MRP, paid so far and what is still due. */
export async function listRoyalty() {
  const [allAuthors, books, paid] = await Promise.all([
    db.select().from(authors).orderBy(authors.name),
    db.select({ id: products.id, authorId: products.authorId, mrp: products.mrp }).from(products).where(isNotNull(products.authorId)),
    db
      .select({ authorId: royaltyPayments.authorId, total: sql<number>`sum(${royaltyPayments.amount})`.mapWith(Number) })
      .from(royaltyPayments)
      .groupBy(royaltyPayments.authorId),
  ]);
  const flows = salesFlows(await loadSales(books.map((b) => b.id)));

  return allAuthors.map((a) => {
    const mine = new Map(books.filter((b) => b.authorId === a.id).map((b) => [b.id, perCopyRoyalty(b.mrp, a.royaltyPercent)]));
    let b2b = 0;
    let direct = 0;
    let earned = 0;
    for (const f of flows) {
      const perCopy = mine.get(f.productId);
      if (perCopy === undefined) continue;
      const qty = soldQty(f);
      if (f.kind === "b2b" || f.kind === "b2bReturn") b2b += qty;
      else direct += qty;
      earned += qty * perCopy;
    }
    const total = round2(paid.find((p) => p.authorId === a.id)?.total ?? 0);
    return {
      id: a.id, name: a.name, percent: a.royaltyPercent,
      b2b, direct, units: b2b + direct,
      earned: round2(earned), paid: total, due: round2(earned - total),
    };
  });
}

export type RoyaltyRow = Awaited<ReturnType<typeof listRoyalty>>[number];

export async function listRoyaltyPayments() {
  return db
    .select({
      id: royaltyPayments.id,
      authorId: royaltyPayments.authorId,
      authorName: authors.name,
      amount: royaltyPayments.amount,
      date: royaltyPayments.date,
      mode: royaltyPayments.mode,
      reference: royaltyPayments.reference,
      note: royaltyPayments.note,
    })
    .from(royaltyPayments)
    .innerJoin(authors, eq(authors.id, royaltyPayments.authorId))
    .orderBy(desc(royaltyPayments.date), desc(royaltyPayments.id));
}

export type RoyaltyPaymentRow = Awaited<ReturnType<typeof listRoyaltyPayments>>[number];

/** The latest online/retail sales, returns, free and damaged copies, newest first. */
export async function listBookEntries(limit = 100) {
  return db
    .select({
      id: bookEntries.id,
      date: bookEntries.date,
      type: bookEntries.type,
      quantity: bookEntries.quantity,
      book: products.name,
      channel: bookEntries.channel,
      reference: bookEntries.reference,
      note: bookEntries.note,
      invoiceNumber: invoices.number,
    })
    .from(bookEntries)
    .innerJoin(products, eq(products.id, bookEntries.productId))
    .leftJoin(invoices, eq(invoices.id, bookEntries.invoiceId))
    .orderBy(desc(bookEntries.date), desc(bookEntries.id))
    .limit(limit);
}

export type BookEntryRow = Awaited<ReturnType<typeof listBookEntries>>[number];

/** Copies already returned against one invoice, per book. */
export async function returnedByProduct(invoiceId: number) {
  const rows = await db
    .select({ productId: bookEntries.productId, qty: sql<number>`sum(${bookEntries.quantity})`.mapWith(Number) })
    .from(bookEntries)
    .where(and(eq(bookEntries.invoiceId, invoiceId), eq(bookEntries.type, "return")))
    .groupBy(bookEntries.productId);
  return new Map(rows.map((r) => [r.productId, r.qty]));
}

/** Everything on one author's royalty & stock ledger for a period, or null if the author doesn't exist. */
export async function getAuthorStatement(authorId: number, from: string, to: string) {
  const [author] = await db.select().from(authors).where(eq(authors.id, authorId));
  if (!author) return null;

  const books = (
    await db
      .select({ id: products.id, name: products.name, sku: products.sku, isbn: products.isbn, mrp: products.mrp, stock: products.stock })
      .from(products)
      .where(eq(products.authorId, authorId))
      .orderBy(asc(products.name))
  ).map((b) => ({ ...b, perCopy: perCopyRoyalty(b.mrp, author.royaltyPercent) }));
  const ids = books.map((b) => b.id);

  const [sales, printed, movements, payments] = await Promise.all([
    loadSales(ids),
    ids.length
      ? db
          .select({ productId: printOrders.productId, qty: printOrders.receivedQty, date: printOrders.receivedDate })
          .from(printOrders)
          .where(and(inArray(printOrders.productId, ids), eq(printOrders.status, "received")))
      : [],
    // Only hand-made stock changes: sales, print receipts and entries are read from their own records above.
    ids.length
      ? db
          .select()
          .from(stockMovements)
          .where(and(inArray(stockMovements.productId, ids), inArray(stockMovements.type, ["purchase", "adjustment"])))
      : [],
    db
      .select()
      .from(royaltyPayments)
      .where(eq(royaltyPayments.authorId, authorId))
      .orderBy(asc(royaltyPayments.date), asc(royaltyPayments.id)),
  ]);

  const flows: Flow[] = [
    ...salesFlows(sales),
    ...printed.map((p) => ({ productId: p.productId, date: p.date, kind: "inward" as const, qty: p.qty })),
    ...movements.map((m) => ({
      productId: m.productId,
      date: m.date,
      kind: m.type === "purchase" || m.note === "Opening stock" ? ("inward" as const) : ("adjust" as const),
      qty: m.quantity,
    })),
  ];
  const ledger = buildLedger({ books, flows, payments, from, to });
  const inRange = (d: string) => d >= from && d <= to;
  const perCopy = new Map(books.map((b) => [b.id, b.perCopy]));
  const title = new Map(books.map((b) => [b.id, b.name]));

  // Shop / distributor ledger: one row per invoice that sent or got back copies in the period.
  const byInvoice = new Map<number, {
    date: string; number: string; customer: string; city: string; sent: number; returned: number; royalty: number;
  }>();
  const invoiceRow = (s: Sales["sold"][number]) => {
    let row = byInvoice.get(s.invoiceId);
    if (!row) {
      row = { date: s.date, number: s.number, customer: s.customer, city: s.city, sent: 0, returned: 0, royalty: 0 };
      byInvoice.set(s.invoiceId, row);
    }
    return row;
  };
  for (const s of sales.sold) {
    if (!inRange(s.date)) continue;
    const row = invoiceRow(s);
    row.sent += s.quantity;
    row.royalty += s.quantity * perCopy.get(s.productId)!;
  }
  for (const e of sales.entries) {
    if (e.invoiceId === null || e.type !== "return" || !inRange(e.date)) continue;
    const source = sales.sold.find((s) => s.invoiceId === e.invoiceId);
    if (!source) continue;
    const row = invoiceRow(source);
    row.returned += e.quantity;
    row.royalty -= e.quantity * perCopy.get(e.productId)!;
  }
  const dispatches = [...byInvoice.values()]
    .map((r) => ({ ...r, net: r.sent - r.returned, royalty: round2(r.royalty) }))
    .sort((a, b) => a.date.localeCompare(b.date) || a.number.localeCompare(b.number));

  // Online / retail ledger.
  const direct = sales.entries
    .filter((e) => inRange(e.date))
    .map((e) => ({ e, kind: entryKind(e) }))
    .filter(({ kind }) => kind === "direct" || kind === "directReturn")
    .map(({ e, kind }) => {
      const qty = kind === "direct" ? e.quantity : -e.quantity;
      return {
        date: e.date,
        type: e.type,
        book: title.get(e.productId)!,
        channel: e.channel,
        reference: e.reference,
        qty,
        royalty: round2(qty * perCopy.get(e.productId)!),
      };
    });

  return { author, books, from, to, ledger, dispatches, direct, payments: payments.filter((p) => inRange(p.date)) };
}

export type AuthorStatement = NonNullable<Awaited<ReturnType<typeof getAuthorStatement>>>;
