// Copies book photos from the website into the ERP's own picture store, for books that have no photo here.
// Books that already have a photo are left alone, and deleting a photo in either place never affects the other.
import crypto from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { db } from "./index";
import { audit } from "./audit";
import { productImages, products, webLinks } from "./schema";
import { today } from "../lib/date";
import { deleteImage, uploadImage, type StoredImage } from "../lib/imagekit";
import type { WebOnline } from "../lib/website-online";
import { downloadWebsitePhoto } from "../lib/website-photo";

const TIME_LIMIT = 40_000; // books not reached in this time get their photos on the next sync

/** Returns how many photos were added. Never throws: photos must not make the sales sync fail. */
export async function copyWebsitePhotos(data: WebOnline, by: string): Promise<number> {
  const started = Date.now();
  let added = 0;
  try {
    const links = await db.select().from(webLinks).where(eq(webLinks.kind, "book"));
    const books = await db
      .select({ id: products.id, name: products.name })
      .from(products)
      .where(sql`not exists (select 1 from product_images where product_id = ${products.id})`);
    for (const book of books) {
      if (Date.now() - started > TIME_LIMIT) break;
      const ids = links.filter((l) => l.erpId === book.id).map((l) => l.websiteId);
      const source = data.books.find((b) => ids.includes(b.id) && b.images.length > 0);
      if (source) added += await copyBook(book, source.images, by);
    }
  } catch (error) {
    console.error("Website photos skipped", error);
  }
  return added;
}

async function copyBook(book: { id: number; name: string }, addresses: string[], by: string): Promise<number> {
  const photos = await Promise.all(addresses.map(downloadWebsitePhoto));
  if (!photos[0]) return 0; // without its cover the book would show an inside page; try again next time
  const good = photos.filter((p) => p !== null);

  const uploads = await Promise.allSettled(
    good.map((p) => uploadImage(p.data, `book-${book.id}-${crypto.randomUUID().slice(0, 8)}.${p.ext}`))
  );
  const stored = uploads.filter((u): u is PromiseFulfilledResult<StoredImage> => u.status === "fulfilled").map((u) => u.value);
  let saved = false;
  try {
    const failed = uploads.find((u) => u.status === "rejected");
    if (failed) throw failed.reason;
    saved = await db.transaction(async (tx) => {
      // Someone may have added photos meanwhile, or a second sync may be running.
      await tx.execute(sql`select pg_advisory_xact_lock(71008)`);
      const [taken] = await tx.select({ id: productImages.id }).from(productImages).where(eq(productImages.productId, book.id)).limit(1);
      if (taken) return false;
      await tx.insert(productImages).values(
        stored.map((s, i) => ({ productId: book.id, fileId: s.fileId, path: s.path, sortOrder: i, createdAt: today() }))
      );
      await audit("update", "product", book.id, `Added ${stored.length} photo${stored.length === 1 ? "" : "s"} to "${book.name}" from the website`, tx, by);
      return true;
    });
  } catch (error) {
    console.error(`Website photos of book ${book.id} were not saved`, error);
  }
  // Don't leave files behind in ImageKit that no book points to.
  if (!saved) await Promise.allSettled(stored.map((s) => deleteImage(s.fileId)));
  return saved ? stored.length : 0;
}
