// B2B / B2C arithmetic. Pure (no database), so it can be checked on its own.
import type { WebBookLine, WebDay } from "./website-summary";

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Website money. The gateway fee applies to online payments only; Cash on Delivery does not pass through it. */
export function b2cMoney(days: WebDay[], feePercent: number) {
  const sum = (key: Exclude<keyof WebDay, "date">) => round2(days.reduce((s, d) => s + d[key], 0));
  const online = sum("online");
  const fee = round2((online * feePercent) / 100);
  const onlineNet = round2(online - fee);
  const codReceived = sum("codReceived");
  return {
    orders: sum("orders"),
    sales: sum("sales"),
    online,
    fee,
    onlineNet,
    codReceived,
    codPending: sum("codPending"),
    bank: round2(onlineNet + codReceived),
  };
}

const isbnKey = (s: string) => s.replace(/[^0-9Xx]/g, "").toUpperCase();
const titleKey = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();

export interface BookRow { title: string; b2b: number; b2c: number; total: number; inErp: boolean }

/** One row per book. Website books are matched to ERP books by ISBN, and by title when the ISBN doesn't match. */
export function mergeBookSales(
  books: { id: number; name: string; isbn: string }[],
  b2bQty: Map<number, number>,
  web: WebBookLine[]
): BookRow[] {
  const rows = new Map<string, BookRow>(
    books.map((b) => [`erp:${b.id}`, { title: b.name, b2b: b2bQty.get(b.id) ?? 0, b2c: 0, total: 0, inErp: true }])
  );
  const byIsbn = new Map(books.filter((b) => isbnKey(b.isbn)).map((b) => [isbnKey(b.isbn), `erp:${b.id}`]));
  const byTitle = new Map(books.map((b) => [titleKey(b.name), `erp:${b.id}`]));

  for (const line of web) {
    const key = byIsbn.get(isbnKey(line.isbn)) ?? byTitle.get(titleKey(line.title)) ?? `web:${titleKey(line.title)}`;
    let row = rows.get(key);
    if (!row) rows.set(key, (row = { title: line.title, b2b: 0, b2c: 0, total: 0, inErp: false }));
    row.b2c += line.quantity;
  }

  return [...rows.values()]
    .map((r) => ({ ...r, total: r.b2b + r.b2c }))
    .filter((r) => r.b2b !== 0 || r.b2c !== 0)
    .sort((a, b) => b.total - a.total || a.title.localeCompare(b.title));
}

/** Newest first: orders, money and which books sold on each day. */
export function webByDay(days: WebDay[], books: WebBookLine[]) {
  return [...days]
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((d) => {
      const lines = books.filter((l) => l.date === d.date);
      return {
        date: d.date,
        orders: d.orders,
        sales: d.sales,
        copies: lines.reduce((s, l) => s + l.quantity, 0),
        books: lines.map((l) => ({ title: l.title, quantity: l.quantity })),
      };
    });
}
