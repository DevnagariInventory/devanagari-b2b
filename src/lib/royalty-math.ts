// Royalty and stock arithmetic for the author ledger. Pure (no database), so it can be checked on its own.
//   Royalty per copy = MRP x %            (MRP based)
//                    = (price - cost) x %  (profit based; never below zero)
//                    = a fixed amount
//   Net sold         = (shop/distributor sales + online/retail sales) - returns
//   Closing stock    = opening stock + printed inward - (net sold + free/damaged) +/- stock corrections

import { today } from "./date";

const round2 = (n: number) => Math.round(n * 100) / 100;

export const ROYALTY_METHODS = ["mrp", "profit", "fixed"] as const;
export type RoyaltyMethod = (typeof ROYALTY_METHODS)[number];

export interface RoyaltyTerm {
  method: RoyaltyMethod;
  value: number; // percent for mrp/profit, rupees per copy for fixed
  cost: number; // cost per copy, used by the profit method
}

/** `price` is what one copy actually sold for, before GST. */
export function royaltyPerCopy(term: RoyaltyTerm, mrp: number, price: number): number {
  if (term.method === "fixed") return round2(term.value);
  const base = term.method === "profit" ? Math.max(0, price - term.cost) : mrp;
  return round2((base * term.value) / 100);
}

/** The terms in force on a date: the latest one that had started, else the author's % of MRP. */
export function termOn(
  terms: (RoyaltyTerm & { effectiveFrom: string })[],
  date: string,
  authorPercent: number
): RoyaltyTerm {
  let found: (RoyaltyTerm & { effectiveFrom: string }) | undefined;
  for (const t of terms) {
    if (t.effectiveFrom <= date && (!found || t.effectiveFrom > found.effectiveFrom)) found = t;
  }
  return found ?? { method: "mrp", value: authorPercent, cost: 0 };
}

export function termLabel(t: RoyaltyTerm): string {
  if (t.method === "fixed") return `₹${t.value} per copy`;
  return t.method === "profit" ? `${t.value}% of profit (cost ₹${t.cost})` : `${t.value}% of MRP`;
}

/** The rate as the author is told it: the publisher's cost per copy is left out. */
export function publicTermLabel(t: RoyaltyTerm): string {
  return t.method === "profit" ? `${t.value}% of profit` : termLabel(t);
}

/**
 * inward = printed/received, adjust = stock correction (signed), free = free or damaged copies,
 * web = sold on the website: it earns royalty but is not taken off the stock kept here.
 */
export type FlowKind = "inward" | "adjust" | "b2b" | "b2bReturn" | "direct" | "directReturn" | "web" | "free";

export interface Flow {
  productId: number;
  date: string; // yyyy-mm-dd
  kind: FlowKind;
  qty: number;
  royalty?: number; // per copy, for sales and returns
}

const STOCK_SIGN: Record<FlowKind, number> = {
  inward: 1, adjust: 1, b2b: -1, b2bReturn: 1, direct: -1, directReturn: 1, web: 0, free: -1,
};
const SOLD_SIGN: Record<FlowKind, number> = {
  inward: 0, adjust: 0, b2b: 1, b2bReturn: -1, direct: 1, directReturn: -1, web: 1, free: 0,
};

/** Copies on which royalty is due (negative when returns outweigh sales). */
export const soldQty = (f: Flow) => SOLD_SIGN[f.kind] * f.qty;
const stockDelta = (f: Flow) => STOCK_SIGN[f.kind] * f.qty;

export interface LedgerBook {
  id: number;
  stock: number; // stock right now
}

export interface MonthRow {
  month: string; // yyyy-mm
  inward: number;
  b2b: number; // net of returns
  direct: number; // net of returns
  web: number; // website sales
  free: number;
  adjust: number;
  netSold: number;
  closing: number;
  earned: number;
  paid: number;
  balance: number; // running: still owed to the author at the end of the month
}

const nextMonth = (m: string) => {
  const [y, mo] = m.split("-").map(Number);
  return mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, "0")}`;
};

export function buildLedger(input: {
  books: LedgerBook[];
  flows: Flow[];
  payments: { date: string; amount: number }[];
  from: string;
  to: string;
}) {
  const { books, from, to } = input;
  const ids = new Set(books.map((b) => b.id));
  const flows = input.flows.filter((f) => ids.has(f.productId));
  const royaltyOf = (f: Flow) => soldQty(f) * (f.royalty ?? 0);
  const inRange = (d: string) => d >= from && d <= to;

  // Work backwards from today's stock, so the ledger always agrees with the stock the app shows.
  const stockNow = books.reduce((s, b) => s + b.stock, 0);
  const openingStock = stockNow - flows.filter((f) => f.date >= from).reduce((s, f) => s + stockDelta(f), 0);
  const openingBalance = round2(
    flows.filter((f) => f.date < from).reduce((s, f) => s + royaltyOf(f), 0) -
      input.payments.filter((p) => p.date < from).reduce((s, p) => s + p.amount, 0)
  );

  const within = flows.filter((f) => inRange(f.date));
  const paidWithin = input.payments.filter((p) => inRange(p.date));
  const dates = [...within.map((f) => f.date), ...paidWithin.map((p) => p.date)].sort();

  const months: MonthRow[] = [];
  let stock = openingStock;
  let balance = openingBalance;
  if (dates.length > 0) {
    // From the first month with anything in it; months in between with nothing still get a row.
    const last = dates[dates.length - 1].slice(0, 7);
    const thisMonth = today().slice(0, 7);
    const wanted = to.slice(0, 7) < thisMonth ? to.slice(0, 7) : thisMonth;
    const end = wanted > last ? wanted : last;
    for (let m = dates[0].slice(0, 7); m <= end; m = nextMonth(m)) {
      const mine = within.filter((f) => f.date.startsWith(m));
      const qty = (...kinds: FlowKind[]) => mine.filter((f) => kinds.includes(f.kind)).reduce((s, f) => s + f.qty, 0);
      const inward = qty("inward");
      const adjust = qty("adjust");
      const free = qty("free");
      const b2b = qty("b2b") - qty("b2bReturn");
      const direct = qty("direct") - qty("directReturn");
      const web = qty("web");
      const earned = round2(mine.reduce((s, f) => s + royaltyOf(f), 0));
      const paid = round2(paidWithin.filter((p) => p.date.startsWith(m)).reduce((s, p) => s + p.amount, 0));
      stock += mine.reduce((s, f) => s + stockDelta(f), 0);
      balance = round2(balance + earned - paid);
      months.push({ month: m, inward, b2b, direct, web, free, adjust, netSold: b2b + direct + web, closing: stock, earned, paid, balance });
    }
  }

  const sum = (key: Exclude<keyof MonthRow, "month">) => round2(months.reduce((s, r) => s + r[key], 0));
  return {
    openingStock,
    openingBalance,
    months,
    totals: {
      inward: sum("inward"), b2b: sum("b2b"), direct: sum("direct"), web: sum("web"), free: sum("free"), adjust: sum("adjust"),
      netSold: sum("netSold"), earned: sum("earned"), paid: sum("paid"),
    },
    closingStock: stock,
    balance,
  };
}

export type Ledger = ReturnType<typeof buildLedger>;
