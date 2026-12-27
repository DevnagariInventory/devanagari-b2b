// Brings the website's authors, books and royalty-earning sales into the ERP.
// ERP records win: an existing author or book is never renamed or repriced, and ERP stock is never touched.
import { createHash } from "node:crypto";
import { sql } from "drizzle-orm";
import { db } from "./index";
import { audit } from "./audit";
import { noteBook } from "./author-history";
import { authors, categories, products, webLinks, webSales, webSync } from "./schema";
import type { Tx } from "./stock";
import { copyWebsitePhotos } from "./website-photos";
import { nowStamp, stampToMs, today } from "../lib/date";
import { fetchWebsiteOnline, type WebOnline } from "../lib/website-online";

const AUTOMATIC = "Website sync";
const CATEGORY = "Website books";

/** "Mr. Anand Mishra" and "Anand  mishra" are the same person. */
const nameKey = (s: string) =>
  s.toLowerCase().replace(/\b(mr|mrs|ms|dr|prof|shri|smt)\b\.?/g, " ").replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();

const isbnKey = (s: string) => {
  const d = s.replace(/[^0-9x]/gi, "").toUpperCase();
  return d.length === 10 || d.length === 13 ? d : "";
};

const copiesOf = (n: number) => `${n} ${n === 1 ? "copy" : "copies"}`;

export async function applyWebsiteData(tx: Tx, data: WebOnline, by: string) {
  await tx.execute(sql`select pg_advisory_xact_lock(71008)`); // one sync at a time
  const links = await tx.select().from(webLinks);
  const erpAuthors = await tx.select({ id: authors.id, name: authors.name }).from(authors).orderBy(authors.id);
  const erpBooks = await tx
    .select({ id: products.id, name: products.name, isbn: products.isbn, authorId: products.authorId })
    .from(products)
    .orderBy(products.id);

  const linked = <T extends { id: number }>(kind: "author" | "book", websiteId: string, list: T[]) => {
    const found = links.find((l) => l.kind === kind && l.websiteId === websiteId);
    return found && list.find((x) => x.id === found.erpId);
  };
  const link = (kind: "author" | "book", websiteId: string, erpId: number) =>
    tx.insert(webLinks).values({ kind, websiteId, erpId })
      .onConflictDoUpdate({ target: [webLinks.kind, webLinks.websiteId], set: { erpId } });

  // 1. Which website books are already here: by an earlier link, then ISBN, then the exact title.
  const bookOf = new Map<string, (typeof erpBooks)[number]>();
  for (const b of data.books) {
    const match =
      linked("book", b.id, erpBooks) ??
      (isbnKey(b.isbn) ? erpBooks.find((e) => isbnKey(e.isbn) === isbnKey(b.isbn)) : undefined) ??
      erpBooks.find((e) => nameKey(e.name) === nameKey(b.title));
    if (match) bookOf.set(b.id, match);
  }

  // 2. Authors. A shared book says who is who even when the two names are spelt differently.
  let authorsAdded = 0;
  const authorOfBook = new Map<string, number>();
  for (const a of data.authors) {
    const name = nameKey(a.name);
    if (!name) continue;
    const theirs = data.books.filter((b) => nameKey(b.author) === name);
    const viaBook = theirs.map((b) => bookOf.get(b.id)?.authorId).find((id) => id != null);
    let id =
      linked("author", a.id, erpAuthors)?.id ?? viaBook ?? erpAuthors.find((e) => nameKey(e.name) === name)?.id;
    if (id == null) {
      // No royalty until the publisher enters what the agreement says.
      const [made] = await tx.insert(authors).values({ name: a.name, royaltyPercent: 0, createdAt: today() }).returning();
      erpAuthors.push({ id: made.id, name: made.name });
      id = made.id;
      authorsAdded++;
    }
    await link("author", a.id, id);
    for (const b of theirs) authorOfBook.set(b.id, id);
  }

  // 3. Books of those authors that are not here yet.
  let booksAdded = 0;
  let categoryId: number | undefined;
  for (const b of data.books) {
    const authorId = authorOfBook.get(b.id);
    let match = bookOf.get(b.id);
    if (!match && authorId != null && b.title) {
      if (categoryId === undefined) {
        await tx.insert(categories).values({ name: CATEGORY, createdAt: today() }).onConflictDoNothing();
        categoryId = (await tx.select().from(categories).where(sql`${categories.name} = ${CATEGORY}`))[0].id;
      }
      const [made] = await tx.insert(products).values({
        name: b.title, authorId, categoryId, sku: "WEB-" + createHash("sha256").update(b.id).digest("hex").slice(0, 8).toUpperCase(),
        isbn: isbnKey(b.isbn), price: b.price, mrp: b.mrp || b.price, stock: 0, lowStockAt: 0,
        publisher: "Devanagari Prakashan", createdAt: today(),
      }).returning();
      match = { id: made.id, name: made.name, isbn: made.isbn, authorId };
      erpBooks.push(match);
      bookOf.set(b.id, match);
      booksAdded++;
      await noteBook(tx, made.id, (n) => `Book "${n}" was added from the website`, by);
    } else if (match && match.authorId === null && authorId != null) {
      await tx.update(products).set({ authorId }).where(sql`${products.id} = ${match.id}`);
      match.authorId = authorId;
      await noteBook(tx, match.id, (n) => `Book "${n}" was linked to your name`, by);
    }
    if (match) await link("book", b.id, match.id);
  }

  // 4. Sales: replace our copy with the website's, and tell each author what changed.
  const fresh = new Map<string, { date: string; productId: number; quantity: number; amount: number }>();
  let skipped = data.unknown;
  for (const s of data.sales) {
    const book = bookOf.get(s.bookId);
    if (!book) {
      skipped += s.quantity;
      continue;
    }
    const key = `${s.date}|${book.id}`;
    const line = fresh.get(key) ?? { date: s.date, productId: book.id, quantity: 0, amount: 0 };
    line.quantity += s.quantity;
    line.amount = Math.round((line.amount + s.amount) * 100) / 100;
    fresh.set(key, line);
  }
  const before = await tx.select().from(webSales);
  // An empty answer after a full one is far more likely a fault than every order being cancelled.
  if (fresh.size === 0 && before.length > 0) throw new Error("The website sent no sales although it did before");

  const change = new Map<number, number>();
  for (const r of before) change.set(r.productId, (change.get(r.productId) ?? 0) - r.quantity);
  for (const r of fresh.values()) change.set(r.productId, (change.get(r.productId) ?? 0) + r.quantity);
  await tx.delete(webSales);
  const list = [...fresh.values()];
  for (let i = 0; i < list.length; i += 500) await tx.insert(webSales).values(list.slice(i, i + 500));
  for (const [productId, d] of change) {
    if (d === 0) continue;
    await noteBook(tx, productId, (n) =>
      d > 0 ? `Website sales: ${copiesOf(d)} of "${n}" added` : `Website sales: ${copiesOf(-d)} of "${n}" removed (cancelled or refunded)`, by);
  }

  const copies = list.reduce((n, r) => n + r.quantity, 0);
  const message = `${copiesOf(copies)} sold on the website${skipped ? `; ${copiesOf(skipped)} could not be matched to a book here` : ""}`;
  if (authorsAdded || booksAdded || [...change.values()].some((d) => d !== 0)) {
    await audit("update", "website", "sync", `Website sync: ${authorsAdded} authors and ${booksAdded} books added; ${message}`, tx, by);
  }
  return { authorsAdded, booksAdded, copies, skipped, message };
}

/** Reads the website now. Failures are recorded and returned, never thrown. */
export async function syncWebsite(by = AUTOMATIC): Promise<{ ok: boolean; message: string }> {
  const data = await fetchWebsiteOnline();
  let result: { ok: boolean; message: string };
  if (!data.ok) {
    result = { ok: false, message: data.reason };
  } else {
    try {
      const done = await db.transaction((tx) => applyWebsiteData(tx, data, by));
      const photos = await copyWebsitePhotos(data, by);
      result = { ok: true, message: photos ? `${done.message}; ${photos} book photos added` : done.message };
    } catch (error) {
      console.error("Website sync failed", error);
      result = { ok: false, message: "Could not save the website sales. Nothing was changed." };
    }
  }
  const row = { at: nowStamp(), ...result };
  await db.insert(webSync).values({ id: 1, ...row }).onConflictDoUpdate({ target: webSync.id, set: row });
  return result;
}

export async function lastWebsiteSync() {
  const [row] = await db.select().from(webSync);
  return row ?? null;
}

/** For pages: read the website if our copy is over an hour old (10 minutes after a failure). Never breaks the page. */
let running = false; // several people opening the page together start only one read of the website
export async function syncWebsiteIfStale() {
  if (running) return;
  running = true;
  try {
    const last = await lastWebsiteSync();
    if (last && Date.now() - stampToMs(last.at) < (last.ok ? 60 : 10) * 60_000) return;
    await syncWebsite();
  } catch (error) {
    console.error("Website sync skipped", error);
  } finally {
    running = false;
  }
}
