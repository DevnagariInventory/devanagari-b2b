"use server";

import { denied } from "@/lib/auth/current";
import { count, eq, sum } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { audit } from "@/db/audit";
import { noteAuthor } from "@/db/author-history";
import { customers, invoiceItems, invoices, products } from "@/db/schema";
import type { Runner } from "@/db/stock";
import { today } from "@/lib/date";
import { FORM_ERROR, parseCustomer, pickStrings, type ActionResult } from "@/lib/validation";

const KEYS = ["name", "mobile", "email", "city", "gstin", "address", "state", "pincode", "type"] as const;
const refresh = () => revalidatePath("/", "layout");

const COLUMN = { "": "Other shops", distributor: "Distributors", retailer: "Retailers", coaching: "Coaching" } as const;

/** Tells each affected author how many of their copies moved between columns. The customer is not named. */
async function noteChannelChange(tx: Runner, customerId: number, from: keyof typeof COLUMN, to: keyof typeof COLUMN) {
  const rows = await tx
    .select({ authorId: products.authorId, copies: sum(invoiceItems.quantity) })
    .from(invoiceItems)
    .innerJoin(invoices, eq(invoices.id, invoiceItems.invoiceId))
    .innerJoin(products, eq(products.id, invoiceItems.productId))
    .where(eq(invoices.customerId, customerId))
    .groupBy(products.authorId);
  for (const r of rows) {
    await noteAuthor(tx, r.authorId, `${r.copies} copies of your books moved from "${COLUMN[from]}" to "${COLUMN[to]}" (a customer's type was changed)`);
  }
}

export async function createCustomer(input: unknown): Promise<ActionResult> {
  const no = await denied("staff");
  if (no) return no;
  const { errors, value } = parseCustomer(pickStrings(input, KEYS));
  if (Object.keys(errors).length) return { ok: false, errors };

  await db.insert(customers).values({ ...value, createdAt: today() });
  await audit("create", "customer", value.name, `Added customer "${value.name}"`);
  refresh();
  return { ok: true };
}

export async function updateCustomer(id: number, input: unknown): Promise<ActionResult> {
  const no = await denied("staff");
  if (no) return no;
  const { errors, value } = parseCustomer(pickStrings(input, KEYS));
  if (Object.keys(errors).length) return { ok: false, errors };

  await db.transaction(async (tx) => {
    const [before] = await tx.select({ type: customers.type }).from(customers).where(eq(customers.id, id)).for("update");
    await tx.update(customers).set(value).where(eq(customers.id, id));
    if (before && before.type !== value.type) await noteChannelChange(tx, id, before.type, value.type);
    await audit("update", "customer", id, `Updated customer "${value.name}"`, tx);
  });
  refresh();
  return { ok: true };
}

export async function deleteCustomer(id: number): Promise<ActionResult> {
  const no = await denied("admin");
  if (no) return no;
  const [{ n: used }] = await db.select({ n: count() }).from(invoices).where(eq(invoices.customerId, id));
  if (used > 0) {
    return {
      ok: false,
      errors: { [FORM_ERROR]: `This customer has ${used} invoice${used === 1 ? "" : "s"}, so it can't be deleted.` },
    };
  }
  const [gone] = await db.select().from(customers).where(eq(customers.id, id));
  await db.delete(customers).where(eq(customers.id, id));
  await audit("delete", "customer", id, `Deleted customer "${gone?.name ?? id}"`);
  refresh();
  return { ok: true };
}
