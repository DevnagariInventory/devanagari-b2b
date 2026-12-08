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

export interface BookRow { title: string; b2b: number; b2c: number; total: number; b2cAmount: number; inErp: boolean }

/** One row per book. Website books are matched to ERP books by ISBN, and by title when the ISBN doesn't match. */
export function mergeBookSales(
  books: { id: number; name: string; isbn: string }[],
  b2bQty: Map<number, number>,
  web: WebBookLine[]
): BookRow[] {
  const rows = new Map<string, BookRow>(
    books.map((b) => [`erp:${b.id}`, { title: b.name, b2b: b2bQty.get(b.id) ?? 0, b2c: 0, total: 0, b2cAmount: 0, inErp: true }])
  );
  const byIsbn = new Map(books.filter((b) => isbnKey(b.isbn)).map((b) => [isbnKey(b.isbn), `erp:${b.id}`]));
  const byTitle = new Map(books.map((b) => [titleKey(b.name), `erp:${b.id}`]));

  for (const line of web) {
    const key = byIsbn.get(isbnKey(line.isbn)) ?? byTitle.get(titleKey(line.title)) ?? `web:${titleKey(line.title)}`;
    let row = rows.get(key);
    if (!row) rows.set(key, (row = { title: line.title, b2b: 0, b2c: 0, total: 0, b2cAmount: 0, inErp: false }));
    row.b2c += line.quantity;
    row.b2cAmount = round2(row.b2cAmount + line.amount);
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

// ---------- Periods and the money timeline ----------

export const MAX_RANGE_DAYS = 1100; // the website refuses longer ranges

const DAY = 86_400_000;
const utc = (date: string) => Date.parse(`${date}T00:00:00Z`);

export const addDays = (date: string, days: number) => new Date(utc(date) + days * DAY).toISOString().slice(0, 10);
export const daysBetween = (from: string, to: string) => Math.round((utc(to) - utc(from)) / DAY) + 1;

/** Puts the two dates in order and keeps the range short enough to be read. */
export function clampRange(from: string, to: string): [string, string] {
  if (from > to) [from, to] = [to, from];
  return daysBetween(from, to) > MAX_RANGE_DAYS ? [addDays(to, 1 - MAX_RANGE_DAYS), to] : [from, to];
}

export interface MoneyPoint { date: string; b2b: number; b2c: number; orders: number }

/** Money reaching the bank on every day of the range: B2B payments (not cash) and website money after the fee. */
export function dailyMoney(
  from: string,
  to: string,
  b2bDaily: { date: string; bank: number }[],
  webDays: WebDay[],
  feePercent: number
): MoneyPoint[] {
  const b2b = new Map<string, number>();
  for (const r of b2bDaily) b2b.set(r.date, (b2b.get(r.date) ?? 0) + r.bank);
  const web = new Map(webDays.map((d) => [d.date, d]));
  return Array.from({ length: daysBetween(from, to) }, (_, i) => {
    const date = addDays(from, i);
    const d = web.get(date);
    return {
      date,
      b2b: round2(b2b.get(date) ?? 0),
      b2c: d ? round2(d.online * (1 - feePercent / 100) + d.codReceived) : 0,
      orders: d?.orders ?? 0,
    };
  });
}

export type BucketUnit = "day" | "week" | "month";

/** Long ranges are grouped into weeks or months so the chart stays readable. `date` is the first day of each group. */
export function bucketMoney(daily: MoneyPoint[]): { unit: BucketUnit; points: MoneyPoint[] } {
  const unit: BucketUnit = daily.length <= 45 ? "day" : daily.length <= 190 ? "week" : "month";
  if (unit === "day") return { unit, points: daily };
  const groups = new Map<string, MoneyPoint>();
  daily.forEach((d, i) => {
    const key = unit === "week" ? daily[i - (i % 7)].date : d.date.slice(0, 7);
    const g = groups.get(key);
    if (!g) groups.set(key, { ...d });
    else {
      g.b2b = round2(g.b2b + d.b2b);
      g.b2c = round2(g.b2c + d.b2c);
      g.orders += d.orders;
    }
  });
  return { unit, points: [...groups.values()] };
}
