// The change history an author may read. Two sources: this table for money, agreement, price and printing changes,
// and the stock movements for every copy that moved. Summaries here must never carry costs or other people's data.
import { and, between, desc, eq, inArray } from "drizzle-orm";
import { db } from "./index";
import { authorHistory, products, stockMovements } from "./schema";
import type { Runner } from "./stock";
import { currentUserName } from "../lib/auth/current";
import { nowStamp } from "../lib/date";

/** Record a change for one author. Pass the transaction as `runner` so it is saved together with the change. */
export async function noteAuthor(runner: Runner, authorId: number | null, summary: string, by?: string) {
  if (authorId === null) return;
  await runner.insert(authorHistory).values({ authorId, at: nowStamp(), summary, createdBy: by ?? (await currentUserName()) });
}

/** The same for a change to a book: finds the book's author and name. Books without an author are skipped. */
export async function noteBook(runner: Runner, productId: number, summary: (book: string) => string, by?: string) {
  const [b] = await runner
    .select({ authorId: products.authorId, name: products.name })
    .from(products)
    .where(eq(products.id, productId));
  if (b) await noteAuthor(runner, b.authorId, summary(b.name), by);
}

type Movement = typeof stockMovements.$inferSelect;

/** A stock movement in the author's words. Hand-typed notes are left out; only the app's own references are shown. */
function describe(m: Movement, book: string): string {
  const n = Math.abs(m.quantity);
  const signed = `${m.quantity > 0 ? "+" : ""}${m.quantity}`;
  const copies = `${n} ${n === 1 ? "copy" : "copies"} of "${book}"`;
  switch (m.type) {
    case "sale": return `${copies} sent (${m.note})`;
    case "sale_edit": return `${copies} ${m.quantity > 0 ? "taken off" : "added to"} a bill (${m.note})`;
    case "sale_void": return `${copies} came back (${m.note})`;
    case "purchase": return `${copies} added to stock`;
    case "adjustment": return `Stock of "${book}" corrected by ${signed}`;
    case "print_receipt": return `${copies} ${m.quantity > 0 ? "received from printing" : "taken out of stock"} (${m.note})`;
    case "return": return `${copies} returned`;
    case "direct_sale": return `${copies} sold online or direct`;
    case "free": return `${copies} given as free or specimen copies`;
    case "damaged": return `${copies} recorded as damaged`;
    case "entry_void": return `A sale, return or free-copy entry for "${book}" was removed (stock ${signed})`;
  }
}

/** Newest first, everything between the two dates (up to `limit` rows). `books` are the author's books. */
export async function getAuthorHistory(
  authorId: number, books: { id: number; name: string }[], from: string, to: string, limit = 2000
) {
  const names = new Map(books.map((b) => [b.id, b.name]));
  const [changes, movements] = await Promise.all([
    db
      .select({ at: authorHistory.at, summary: authorHistory.summary })
      .from(authorHistory)
      .where(and(eq(authorHistory.authorId, authorId), between(authorHistory.at, from, `${to} 23:59:59`)))
      .orderBy(desc(authorHistory.at), desc(authorHistory.id))
      .limit(limit),
    names.size
      ? db
          .select()
          .from(stockMovements)
          .where(and(inArray(stockMovements.productId, [...names.keys()]), between(stockMovements.date, from, to)))
          .orderBy(desc(stockMovements.date), desc(stockMovements.id))
          .limit(limit)
      : [],
  ]);
  return [
    ...changes.map((c) => ({ date: c.at.slice(0, 10), time: c.at.slice(11, 16), summary: c.summary })),
    ...movements.map((m) => ({ date: m.date, time: "", summary: describe(m, names.get(m.productId)!) })),
  ]
    .sort((a, b) => b.date.localeCompare(a.date) || b.time.localeCompare(a.time))
    .slice(0, limit);
}
