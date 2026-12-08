"use server";

import { currentUserName, denied, getUser } from "@/lib/auth/current";
import { and, eq, isNull, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { audit } from "@/db/audit";
import { noteAuthor, noteBook } from "@/db/author-history";
import { listRoyalty } from "@/db/royalty";
import { moveStock } from "@/db/stock";
import { authors, bookEntries, invoiceItems, invoices, products, royaltyPayments, royaltyTerms } from "@/db/schema";
import { formatDate, today } from "@/lib/date";
import { formatINR } from "@/lib/format";
import { publicTermLabel, termLabel } from "@/lib/royalty-math";
import { FORM_ERROR, pickStrings, type ActionResult } from "@/lib/validation";
import { ENTRY_LABEL, parseBookEntry, parseRoyaltyPayment, parseRoyaltyTerm } from "@/lib/validation-ops";
import { syncWebsite } from "@/db/website-sync";

const refresh = () => revalidatePath("/", "layout");

export async function payRoyalty(authorId: number, input: unknown): Promise<ActionResult> {
  const no = await denied("admin");
  if (no) return no;
  const { errors, value } = parseRoyaltyPayment(pickStrings(input, ["amount", "date", "mode", "reference", "note"] as const));
  if (Object.keys(errors).length) return { ok: false, errors };

  const [author] = await db.select().from(authors).where(eq(authors.id, authorId));
  if (!author) return { ok: false, errors: { [FORM_ERROR]: "This author no longer exists." } };

  const due = (await listRoyalty()).find((r) => r.id === authorId)?.due ?? 0;
  if (value.amount > due) {
    return { ok: false, errors: { amount: due > 0 ? `Only ${formatINR(due)} is due` : "No royalty is due for this author" } };
  }

  await db.transaction(async (tx) => {
    await tx.insert(royaltyPayments).values({ ...value, authorId, createdAt: today() });
    await noteAuthor(tx, authorId, `Royalty payment of ${formatINR(value.amount)} recorded (${value.mode}, dated ${formatDate(value.date)})`);
    await audit("create", "royalty", authorId, `Paid ${formatINR(value.amount)} royalty to ${author.name} (${value.mode})`, tx);
  });
  refresh();
  return { ok: true };
}

export async function deleteRoyaltyPayment(id: number): Promise<ActionResult> {
  const no = await denied("admin");
  if (no) return no;
  const [pay] = await db.select().from(royaltyPayments).where(eq(royaltyPayments.id, id));
  if (!pay) return { ok: true };
  const [author] = await db.select().from(authors).where(eq(authors.id, pay.authorId));
  await db.transaction(async (tx) => {
    await tx.delete(royaltyPayments).where(eq(royaltyPayments.id, id));
    await noteAuthor(tx, pay.authorId, `Royalty payment of ${formatINR(pay.amount)} dated ${formatDate(pay.date)} was removed`);
    await audit("delete", "royalty", pay.authorId, `Removed royalty payment of ${formatINR(pay.amount)} to ${author?.name ?? "author"}`, tx);
  });
  refresh();
  return { ok: true };
}

const ENTRY_KEYS = ["type", "productId", "quantity", "date", "channel", "invoiceNumber", "reference", "note", "price"] as const;
const MOVEMENT = {
  online: "direct_sale", retail: "direct_sale", return: "return", free: "free", specimen: "free", damaged: "damaged",
} as const;

/** Record an online/retail sale, a return, or free/damaged copies. Stock moves with it. */
export async function addBookEntry(input: unknown): Promise<ActionResult> {
  const no = await denied("admin");
  if (no) return no;
  const { errors, value } = parseBookEntry(pickStrings(input, ENTRY_KEYS));
  if (Object.keys(errors).length) return { ok: false, errors };
  const user = await getUser();

  const result = await db.transaction(async (tx): Promise<ActionResult> => {
    // Lock the book so two entries saved together can't both pass the checks below.
    const [book] = await tx.select().from(products).where(eq(products.id, value.productId)).for("update");
    if (!book) return { ok: false, errors: { productId: "This book no longer exists" } };
    const total = sql<number>`coalesce(sum(${bookEntries.quantity}), 0)`.mapWith(Number);
    let invoiceId: number | null = null;

    if (value.type !== "return") {
      if (value.quantity > book.stock) return { ok: false, errors: { quantity: `Only ${book.stock} in stock` } };
    } else if (value.invoiceNumber) {
      const [inv] = await tx
        .select()
        .from(invoices)
        .where(sql`lower(${invoices.number}) = lower(${value.invoiceNumber})`);
      if (!inv) return { ok: false, errors: { invoiceNumber: "No invoice with this number" } };
      if (value.date < inv.date) return { ok: false, errors: { date: "Can't be before the invoice date" } };
      const [sold] = await tx
        .select({ n: sql<number>`coalesce(sum(${invoiceItems.quantity}), 0)`.mapWith(Number) })
        .from(invoiceItems)
        .where(and(eq(invoiceItems.invoiceId, inv.id), eq(invoiceItems.productId, book.id)));
      const [back] = await tx
        .select({ n: total })
        .from(bookEntries)
        .where(and(eq(bookEntries.invoiceId, inv.id), eq(bookEntries.productId, book.id), eq(bookEntries.type, "return")));
      if (sold.n === 0) return { ok: false, errors: { invoiceNumber: "This book is not on that invoice" } };
      if (value.quantity > sold.n - back.n) {
        return { ok: false, errors: { quantity: `Only ${sold.n - back.n} can still be returned on this invoice` } };
      }
      invoiceId = inv.id;
    } else {
      const [sold] = await tx
        .select({ n: total })
        .from(bookEntries)
        .where(and(eq(bookEntries.productId, book.id), sql`${bookEntries.type} in ('online', 'retail')`));
      const [back] = await tx
        .select({ n: total })
        .from(bookEntries)
        .where(and(eq(bookEntries.productId, book.id), eq(bookEntries.type, "return"), isNull(bookEntries.invoiceId)));
      if (value.quantity > sold.n - back.n) {
        return {
          ok: false,
          errors: { quantity: `Only ${sold.n - back.n} online/retail copies can be returned. For a shop return, enter its invoice number.` },
        };
      }
    }

    const { invoiceNumber, price, ...entry } = value;
    const [row] = await tx
      .insert(bookEntries)
      // A return against an invoice is priced from that invoice, not from this form.
      .values({ ...entry, unitPrice: invoiceId ? null : price, invoiceId, createdBy: user?.name ?? "", createdAt: today() })
      .returning();
    const delta = value.type === "return" ? value.quantity : -value.quantity;
    await moveStock(tx, book.id, delta, MOVEMENT[value.type], value.reference || value.channel || ENTRY_LABEL[value.type]);
    const against = invoiceNumber ? ` against ${invoiceNumber}` : "";
    await audit("create", "royalty", row.id, `${ENTRY_LABEL[value.type]}: ${value.quantity} x "${book.name}"${against}`, tx);
    return { ok: true };
  });
  if (result.ok) refresh();
  return result;
}

export async function deleteBookEntry(id: number): Promise<ActionResult> {
  const no = await denied("admin");
  if (no) return no;
  try {
    await db.transaction(async (tx) => {
      // Delete first and use what came back, so a double click can't move the stock twice.
      const [e] = await tx.delete(bookEntries).where(eq(bookEntries.id, id)).returning();
      if (!e) return;
      const delta = e.type === "return" ? -e.quantity : e.quantity;
      await moveStock(tx, e.productId, delta, "entry_void", `${ENTRY_LABEL[e.type]} entry removed`);
      await audit("delete", "royalty", id, `Removed ${ENTRY_LABEL[e.type].toLowerCase()} entry of ${e.quantity} copies`, tx);
    });
  } catch (e) {
    if (e instanceof Error && /below zero/.test(e.message)) {
      return { ok: false, errors: { [FORM_ERROR]: "Those returned copies have already gone out again, so this can't be removed." } };
    }
    throw e;
  }
  refresh();
  return { ok: true };
}

/** Set how a book earns royalty from a date. Saving the same date again replaces it. */
export async function setRoyaltyTerm(productId: number, input: unknown): Promise<ActionResult> {
  const no = await denied("admin");
  if (no) return no;
  const { errors, value } = parseRoyaltyTerm(pickStrings(input, ["method", "value", "cost", "effectiveFrom"] as const));
  if (Object.keys(errors).length) return { ok: false, errors };
  const [book] = await db.select().from(products).where(eq(products.id, productId));
  if (!book) return { ok: false, errors: { [FORM_ERROR]: "This book no longer exists." } };
  const user = await getUser();

  await db.transaction(async (tx) => {
    await tx
      .insert(royaltyTerms)
      .values({ ...value, productId, createdBy: user?.name ?? "", createdAt: today() })
      .onConflictDoUpdate({
        target: [royaltyTerms.productId, royaltyTerms.effectiveFrom],
        set: { method: value.method, value: value.value, cost: value.cost, createdBy: user?.name ?? "" },
      });
    await noteBook(tx, productId, (b) =>
      `Royalty for "${b}" set to ${publicTermLabel(value)}, for sales from ${formatDate(value.effectiveFrom)}`
    );
    await audit("update", "royalty", productId, `Royalty for "${book.name}": ${termLabel(value)} from ${value.effectiveFrom}`, tx);
  });
  refresh();
  return { ok: true };
}

export async function deleteRoyaltyTerm(id: number): Promise<ActionResult> {
  const no = await denied("admin");
  if (no) return no;
  await db.transaction(async (tx) => {
    const [term] = await tx.delete(royaltyTerms).where(eq(royaltyTerms.id, id)).returning();
    if (term) {
      await noteBook(tx, term.productId, (b) =>
        `Royalty terms ${publicTermLabel(term)} (from ${formatDate(term.effectiveFrom)}) removed for "${b}"`
      );
      await audit("delete", "royalty", term.productId, `Removed royalty terms ${termLabel(term)} from ${term.effectiveFrom}`, tx);
    }
  });
  refresh();
  return { ok: true };
}

/** The "Update from website" button. */
export async function syncWebsiteNow(): Promise<ActionResult> {
  const no = await denied("admin");
  if (no) return no;
  const result = await syncWebsite(await currentUserName());
  revalidatePath("/", "layout");
  return result.ok ? { ok: true } : { ok: false, errors: { [FORM_ERROR]: result.message } };
}
