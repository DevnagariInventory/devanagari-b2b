import { and, asc, desc, eq, inArray, isNotNull, sql } from "drizzle-orm";
import { db } from "./index";
import {
  authors, bookEntries, customers, invoiceItems, invoices, printOrders, products, royaltyPayments, royaltyTerms,
  stockMovements, webSales,
} from "./schema";
import {
  buildLedger, publicTermLabel, royaltyPerCopy, soldQty, termLabel, termOn, type Flow, type FlowKind,
} from "../lib/royalty-math";
import { today } from "../lib/date";

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Invoice lines and non-invoice entries for these books: everything that earns (or takes back) royalty. */
async function loadSales(productIds: number[]) {
  if (productIds.length === 0) return { sold: [], entries: [], terms: [], web: [] };
  const [sold, entries, terms, web] = await Promise.all([
    db
      .select({
        productId: invoiceItems.productId,
        quantity: invoiceItems.quantity,
        unitPrice: invoiceItems.unitPrice,
        date: invoices.date,
        invoiceId: invoices.id,
        number: invoices.number,
        customer: customers.name,
        city: customers.city,
        segment: customers.type,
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
    db.select().from(royaltyTerms).where(inArray(royaltyTerms.productId, productIds)),
    db.select().from(webSales).where(inArray(webSales.productId, productIds)).orderBy(asc(webSales.date), asc(webSales.id)),
  ]);
  return { sold, entries, terms, web };
}

type Sales = Awaited<ReturnType<typeof loadSales>>;

function entryKind(e: Sales["entries"][number]): FlowKind {
  if (e.type === "return") return e.invoiceId === null ? "directReturn" : "b2bReturn";
  return e.type === "online" || e.type === "retail" ? "direct" : "free";
}

/** What royalty needs to know about a book: its prices and the author's default %. */
type PricedBook = { id: number; mrp: number; price: number; percent: number };

/** Royalty per copy for each sale or return, under the terms that applied to that sale. */
function rater(books: PricedBook[], sales: Sales) {
  const info = new Map(books.map((b) => [b.id, b]));
  const rate = (productId: number, date: string, price: number | null) => {
    const b = info.get(productId)!;
    const term = termOn(sales.terms.filter((t) => t.productId === productId), date, b.percent);
    return royaltyPerCopy(term, b.mrp, price ?? b.price);
  };
  return {
    sold: (s: Sales["sold"][number]) => rate(s.productId, s.date, s.unitPrice),
    web: (w: Sales["web"][number]) => rate(w.productId, w.date, w.amount / w.quantity),
    entry: (e: Sales["entries"][number]) => {
      // A return against an invoice takes back exactly what that invoice earned.
      if (e.invoiceId !== null) {
        const lines = sales.sold.filter((s) => s.invoiceId === e.invoiceId && s.productId === e.productId);
        const copies = lines.reduce((n, s) => n + s.quantity, 0);
        if (copies) return rate(e.productId, lines[0].date, lines.reduce((n, s) => n + s.unitPrice * s.quantity, 0) / copies);
      }
      return rate(e.productId, e.date, e.unitPrice);
    },
  };
}

const salesFlows = (sales: Sales, rate: ReturnType<typeof rater>): Flow[] => [
  ...sales.sold.map((s) => ({
    productId: s.productId, date: s.date, kind: "b2b" as const, qty: s.quantity, royalty: rate.sold(s),
  })),
  ...sales.entries.map((e) => ({
    productId: e.productId, date: e.date, kind: entryKind(e), qty: e.quantity, royalty: rate.entry(e),
  })),
  ...sales.web.map((w) => ({
    productId: w.productId, date: w.date, kind: "web" as const, qty: w.quantity, royalty: rate.web(w),
  })),
];

/** Every author's books with what is needed to price their royalty, and all sales of those books. */
async function authorSales() {
  const [allAuthors, books] = await Promise.all([
    db.select().from(authors).orderBy(authors.name),
    db
      .select({ id: products.id, authorId: products.authorId, mrp: products.mrp, price: products.price })
      .from(products)
      .where(isNotNull(products.authorId)),
  ]);
  const percent = new Map(allAuthors.map((a) => [a.id, a.royaltyPercent]));
  const priced = books.map((b) => ({ ...b, percent: percent.get(b.authorId!) ?? 0 }));
  const sales = await loadSales(books.map((b) => b.id));
  return { allAuthors, books: priced, sales, flows: salesFlows(sales, rater(priced, sales)) };
}

/** "10% of MRP", or "Mixed" when an author's books earn in different ways. */
function rateSummary(bookIds: number[], terms: Sales["terms"], authorPercent: number) {
  const labels = new Set(
    bookIds.map((id) => termLabel(termOn(terms.filter((t) => t.productId === id), today(), authorPercent)))
  );
  if (labels.size === 0) return `${authorPercent}% of MRP`;
  return labels.size === 1 ? [...labels][0] : "Mixed";
}

/** Net copies and royalty per author for sales and returns dated in the period. */
export async function royaltyByAuthor(from: string, to: string) {
  const { allAuthors, books, sales, flows } = await authorSales();
  return allAuthors.map((a) => {
    const mine = books.filter((b) => b.authorId === a.id).map((b) => b.id);
    const within = flows.filter((f) => mine.includes(f.productId) && f.date >= from && f.date <= to);
    return {
      author: a.name,
      rate: rateSummary(mine, sales.terms, a.royaltyPercent),
      units: within.reduce((n, f) => n + soldQty(f), 0),
      royalty: round2(within.reduce((n, f) => n + soldQty(f) * f.royalty!, 0)),
    };
  });
}

/** Per author: net copies sold by channel, royalty earned, paid so far and what is still due. */
export async function listRoyalty() {
  const [{ allAuthors, books, sales, flows }, paid] = await Promise.all([
    authorSales(),
    db
      .select({ authorId: royaltyPayments.authorId, total: sql<number>`sum(${royaltyPayments.amount})`.mapWith(Number) })
      .from(royaltyPayments)
      .groupBy(royaltyPayments.authorId),
  ]);

  return allAuthors.map((a) => {
    const mine = books.filter((b) => b.authorId === a.id).map((b) => b.id);
    let b2b = 0;
    let direct = 0;
    let earned = 0;
    for (const f of flows) {
      if (!mine.includes(f.productId)) continue;
      const qty = soldQty(f);
      if (f.kind === "b2b" || f.kind === "b2bReturn") b2b += qty;
      else direct += qty;
      earned += qty * f.royalty!;
    }
    const total = round2(paid.find((p) => p.authorId === a.id)?.total ?? 0);
    return {
      id: a.id, name: a.name, rate: rateSummary(mine, sales.terms, a.royaltyPercent),
      b2b, direct, units: b2b + direct,
      earned: round2(earned), paid: total, due: round2(earned - total),
    };
  });
}

/** Each author's books with the royalty in force today and every saved change. */
export async function listBookTerms() {
  const [books, terms] = await Promise.all([
    db
      .select({
        id: products.id, name: products.name, mrp: products.mrp, price: products.price,
        author: authors.name, authorId: authors.id, percent: authors.royaltyPercent,
      })
      .from(products)
      .innerJoin(authors, eq(authors.id, products.authorId))
      .orderBy(asc(products.name)),
    db.select().from(royaltyTerms).orderBy(asc(royaltyTerms.effectiveFrom)),
  ]);
  return books.map((b) => {
    const mine = terms.filter((t) => t.productId === b.id);
    const now = termOn(mine, today(), b.percent);
    return {
      id: b.id,
      name: b.name,
      author: b.author,
      authorId: b.authorId,
      method: now.method,
      value: now.value,
      cost: now.cost,
      label: termLabel(now),
      // At the normal selling price; real sales use the price actually charged.
      perCopy: royaltyPerCopy(now, b.mrp, b.price),
      history: mine.map((t) => ({ id: t.id, effectiveFrom: t.effectiveFrom, label: termLabel(t) })),
    };
  });
}

export type BookTermRow = Awaited<ReturnType<typeof listBookTerms>>[number];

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

  const bookRows = await db
    .select({
      id: products.id, name: products.name, sku: products.sku, isbn: products.isbn,
      mrp: products.mrp, price: products.price, stock: products.stock,
    })
    .from(products)
    .where(eq(products.authorId, authorId))
    .orderBy(asc(products.name));
  const ids = bookRows.map((b) => b.id);

  const [sales, runs, movements, payments] = await Promise.all([
    loadSales(ids),
    // Every print run, with its edition. Press and cost are the publisher's business and are not read.
    ids.length
      ? db
          .select({
            productId: printOrders.productId, number: printOrders.number, edition: printOrders.edition,
            orderDate: printOrders.orderDate, quantity: printOrders.quantity, status: printOrders.status,
            qty: printOrders.receivedQty, date: printOrders.receivedDate,
          })
          .from(printOrders)
          .where(inArray(printOrders.productId, ids))
          .orderBy(asc(printOrders.orderDate), asc(printOrders.id))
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

  const rate = rater(bookRows.map((b) => ({ ...b, percent: author.royaltyPercent })), sales);
  // The basis in force at the end of the period.
  const books = bookRows.map((b) => {
    const term = termOn(sales.terms.filter((t) => t.productId === b.id), to, author.royaltyPercent);
    return { ...b, term, perCopy: term.method === "profit" ? null : royaltyPerCopy(term, b.mrp, b.price) };
  });
  const flows: Flow[] = [
    ...salesFlows(sales, rate),
    ...runs
      .filter((p) => p.status === "received")
      .map((p) => ({ productId: p.productId, date: p.date, kind: "inward" as const, qty: p.qty })),
    ...movements.map((m) => ({
      productId: m.productId,
      date: m.date,
      kind: m.type === "purchase" || m.note === "Opening stock" ? ("inward" as const) : ("adjust" as const),
      qty: m.quantity,
    })),
  ];
  const ledger = buildLedger({ books, flows, payments, from, to });
  const { totals: all } = buildLedger({ books, flows, payments, from: "0000-01-01", to: "9999-12-31" });
  const lifetime = { earned: all.earned, paid: all.paid };
  const inRange = (d: string) => d >= from && d <= to;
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
    row.royalty += s.quantity * rate.sold(s);
  }
  for (const e of sales.entries) {
    if (e.invoiceId === null || e.type !== "return" || !inRange(e.date)) continue;
    const source = sales.sold.find((s) => s.invoiceId === e.invoiceId);
    if (!source) continue;
    const row = invoiceRow(source);
    row.returned += e.quantity;
    row.royalty -= e.quantity * rate.entry(e);
  }
  const dispatches = [...byInvoice.values()]
    .map((r) => ({ ...r, net: r.sent - r.returned, royalty: round2(r.royalty) }))
    .sort((a, b) => a.date.localeCompare(b.date) || a.number.localeCompare(b.number));

  // Online / retail ledger.
  const entered = sales.entries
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
        royalty: round2(qty * rate.entry(e)),
      };
    });
  const fromWebsite = sales.web
    .filter((w) => inRange(w.date))
    .map((w) => ({
      date: w.date, type: "online" as const, book: title.get(w.productId)!, channel: "Website", reference: "",
      qty: w.quantity, royalty: round2(w.quantity * rate.web(w)),
    }));
  const direct = [...entered, ...fromWebsite].sort((a, b) => a.date.localeCompare(b.date));

  // The period split into online and offline. Offline is everything billed to a customer plus counter and book-fair
  // sales. A return with no invoice is taken as an online one unless its channel says counter or fair.
  const online = { copies: 0, earned: 0 };
  const offline = { copies: 0, earned: 0 };
  const count = (side: typeof online, copies: number, perCopy: number) => {
    side.copies += copies;
    side.earned = round2(side.earned + copies * perCopy);
  };
  for (const s of sales.sold) if (inRange(s.date)) count(offline, s.quantity, rate.sold(s));
  for (const w of sales.web) if (inRange(w.date)) count(online, w.quantity, rate.web(w));
  for (const e of sales.entries) {
    const kind = entryKind(e);
    if (kind === "free" || !inRange(e.date)) continue;
    const isOnline = e.type === "online" || (kind === "directReturn" && !/counter|fair/i.test(e.channel));
    count(isOnline ? online : offline, kind === "direct" ? e.quantity : -e.quantity, rate.entry(e));
  }

  // Net copies of each book sold in the period, and the royalty they earned.
  const soldByBook = new Map<number, number>();
  const earnedByBook = new Map<number, number>();
  for (const f of flows) {
    const copies = soldQty(f);
    if (!copies || !inRange(f.date)) continue;
    soldByBook.set(f.productId, (soldByBook.get(f.productId) ?? 0) + copies);
    earnedByBook.set(f.productId, round2((earnedByBook.get(f.productId) ?? 0) + copies * f.royalty!));
  }

  // Where the copies of each book went in the period.
  const channels = books.map((b) => {
    const invoiced = sales.sold.filter((s) => s.productId === b.id && inRange(s.date));
    const entered = sales.entries.filter((e) => e.productId === b.id && inRange(e.date));
    const to = (segment: string) => invoiced.filter((s) => s.segment === segment).reduce((n, s) => n + s.quantity, 0);
    const of = (type: string) => entered.filter((e) => e.type === type).reduce((n, e) => n + e.quantity, 0);
    const row = {
      id: b.id, book: b.name,
      distributor: to("distributor"), retailer: to("retailer"), coaching: to("coaching"), otherShop: to(""),
      online: of("online") + sales.web.filter((w) => w.productId === b.id && inRange(w.date)).reduce((n, w) => n + w.quantity, 0),
      directSale: of("retail"), returned: of("return"),
    };
    const sent = row.distributor + row.retailer + row.coaching + row.otherShop + row.online + row.directSale;
    return { ...row, sent, net: sent - row.returned };
  });

  const giveaways = sales.entries
    .filter((e) => inRange(e.date) && (e.type === "free" || e.type === "specimen" || e.type === "damaged"))
    .map((e) => ({ date: e.date, book: title.get(e.productId)!, type: e.type, quantity: e.quantity }));

  // Printing, from the first run to today (not limited to the period).
  const printRuns = runs.map((p) => ({
    number: p.number, book: title.get(p.productId)!, edition: p.edition, orderDate: p.orderDate,
    quantity: p.quantity, status: p.status,
    received: p.status === "received" ? p.qty : 0, receivedDate: p.status === "received" ? p.date : "",
  }));
  const byEdition = new Map<string, { book: string; edition: string; printed: number; received: number }>();
  for (const r of printRuns) {
    if (r.status === "cancelled") continue;
    const key = `${r.book}|${r.edition}`;
    const row = byEdition.get(key) ?? { book: r.book, edition: r.edition, printed: 0, received: 0 };
    row.printed += r.quantity;
    row.received += r.received;
    byEdition.set(key, row);
  }
  const editions = [...byEdition.values()].sort((a, b) => a.book.localeCompare(b.book) || a.edition.localeCompare(b.edition));
  // Stock that came in without a print order, so the totals can be reconciled.
  const otherInward = movements
    .filter((m) => m.type === "purchase" || m.note === "Opening stock")
    .reduce((n, m) => n + m.quantity, 0);

  const termChanges = sales.terms
    .map((t) => ({ book: title.get(t.productId)!, from: t.effectiveFrom, label: publicTermLabel(t) }))
    .sort((a, b) => b.from.localeCompare(a.from) || a.book.localeCompare(b.book));

  const firstDate = [...flows.map((f) => f.date), ...payments.map((p) => p.date)].sort()[0] ?? null;

  return {
    author, books, from, to, ledger, dispatches, direct, soldByBook, earnedByBook, channels, giveaways, printRuns, editions,
    otherInward, termChanges, firstDate, lifetime, online, offline, payments: payments.filter((p) => inRange(p.date)),
  };
}

export type AuthorStatement = NonNullable<Awaited<ReturnType<typeof getAuthorStatement>>>;
