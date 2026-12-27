// The website's authors, books and the sales that earn royalty (no customer details). Server only.
import { MAX_IMAGES_PER_PRODUCT } from "./uploads";
import { amount, askWebsite, date, rows, text } from "./website-summary";

export interface WebOnline {
  authors: { id: string; name: string }[];
  books: { id: string; title: string; isbn: string; author: string; price: number; mrp: number; images: string[] }[]; // images: photo addresses, cover first
  sales: { date: string; bookId: string; quantity: number; amount: number }[];
  unknown: number; // copies the website can no longer link to a book
}
export type WebOnlineResult = ({ ok: true } & WebOnline) | { ok: false; reason: string };

function key(v: unknown): string {
  if (typeof v !== "string" || !v || v.length > 200) throw new Error("bad id");
  return v;
}
/** Photos are extra: a missing or odd list must never stop the sales from coming in. */
const photos = (v: unknown) =>
  Array.isArray(v) ? v.filter((u): u is string => typeof u === "string" && u.length <= 1000).slice(0, MAX_IMAGES_PER_PRODUCT) : [];
function copies(v: unknown): number {
  const n = amount(v);
  if (!Number.isInteger(n) || n < 1 || n > 1_000_000) throw new Error("bad quantity");
  return n;
}

// The reply comes from another system, so every value is checked before it is used.
export function parseWebsiteOnline(body: unknown): WebOnlineResult {
  try {
    const b = body as { version?: unknown; authors?: unknown; books?: unknown; sales?: unknown; unknown?: unknown };
    if (b?.version !== 1) throw new Error("unknown version");
    return {
      ok: true,
      authors: rows(b.authors).map((a) => ({ id: key(a.id), name: text(a.name).trim() })),
      books: rows(b.books).map((k) => ({
        id: key(k.id), title: text(k.title).trim(), isbn: text(k.isbn), author: text(k.author).trim(),
        price: amount(k.price), mrp: amount(k.mrp), images: photos(k.images),
      })),
      sales: rows(b.sales).map((l) => ({ date: date(l.date), bookId: key(l.bookId), quantity: copies(l.quantity), amount: amount(l.amount) })),
      unknown: amount(b.unknown),
    };
  } catch {
    return { ok: false, reason: "The website sent a reply this app could not read." };
  }
}

export async function fetchWebsiteOnline(): Promise<WebOnlineResult> {
  const res = await askWebsite("online", {}, 25000); // the whole history, so it may take a few seconds
  return res.ok ? parseWebsiteOnline(res.body) : res;
}
