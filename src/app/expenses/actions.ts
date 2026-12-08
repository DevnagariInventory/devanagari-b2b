"use server";

import { currentUserName, denied } from "@/lib/auth/current";
import { and, eq, ne, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { audit } from "@/db/audit";
import { expenseCategories, expenses } from "@/db/schema";
import { today } from "@/lib/date";
import { formatINR } from "@/lib/format";
import { pickStrings, type ActionResult } from "@/lib/validation";
import { parseExpense, parseExpenseCategory } from "@/lib/validation-ops";

const KEYS = ["description", "amount", "date", "category"] as const;
const refresh = () => revalidatePath("/", "layout");
const badCategory: ActionResult = { ok: false, errors: { category: "Choose a category from the list" } };

async function isKnownCategory(name: string) {
  const [row] = await db.select({ id: expenseCategories.id }).from(expenseCategories).where(eq(expenseCategories.name, name));
  return Boolean(row);
}

export async function createExpense(input: unknown): Promise<ActionResult> {
  const no = await denied("admin");
  if (no) return no;
  const { errors, value } = parseExpense(pickStrings(input, KEYS));
  if (Object.keys(errors).length) return { ok: false, errors };
  if (!(await isKnownCategory(value.category))) return badCategory;

  await db.transaction(async (tx) => {
    const [row] =await tx.insert(expenses).values({ ...value, createdAt: today() }).returning();
    await audit("create", "expense", row.id, `Added expense "${value.description}" ${formatINR(value.amount)} (${value.category})`, tx);
  });
  refresh();
  return { ok: true };
}

export async function updateExpense(id: number, input: unknown): Promise<ActionResult> {
  const no = await denied("admin");
  if (no) return no;
  const { errors, value } = parseExpense(pickStrings(input, KEYS));
  if (Object.keys(errors).length) return { ok: false, errors };
  // An older entry may keep the category it already has.
  const [old] = await db.select().from(expenses).where(eq(expenses.id, id));
  if (value.category !== old?.category && !(await isKnownCategory(value.category))) return badCategory;

  await db.transaction(async (tx) => {
    await tx.update(expenses).set(value).where(eq(expenses.id, id));
    await audit("update", "expense", id, `Updated expense "${value.description}" to ${formatINR(value.amount)}`, tx);
  });
  refresh();
  return { ok: true };
}

export async function deleteExpense(id: number): Promise<ActionResult> {
  const no = await denied("admin");
  if (no) return no;
  const [row] = await db.select().from(expenses).where(eq(expenses.id, id));
  if (!row) return { ok: true };
  await db.transaction(async (tx) => {
    await tx.delete(expenses).where(eq(expenses.id, id));
    await audit("delete", "expense", id, `Deleted expense "${row.description}" ${formatINR(row.amount)}`, tx);
  });
  refresh();
  return { ok: true };
}

const taken: ActionResult = { ok: false, errors: { name: "Already in the list" } };

/** Names are compared without regard to capitals. `except` is the category being edited. */
async function nameTaken(name: string, except = 0) {
  const [same] = await db
    .select({ id: expenseCategories.id })
    .from(expenseCategories)
    .where(and(sql`lower(${expenseCategories.name}) = lower(${name})`, ne(expenseCategories.id, except)));
  return Boolean(same);
}

export async function addExpenseCategory(input: unknown): Promise<ActionResult> {
  const no = await denied("admin");
  if (no) return no;
  const { errors, value } = parseExpenseCategory(pickStrings(input, ["name", "hindi"] as const));
  if (Object.keys(errors).length) return { ok: false, errors };
  if (await nameTaken(value.name)) return taken;

  const createdBy = await currentUserName();
  const [row] = await db
    .insert(expenseCategories)
    .values({ ...value, createdBy, createdAt: today() })
    .onConflictDoNothing() // two admins adding the same name at once
    .returning();
  if (!row) return taken;
  await audit("create", "expense category", row.id, `Added expense category "${row.name}"`);
  refresh();
  return { ok: true };
}

/** Renaming also renames it on the expenses already saved under it, so totals stay together. */
export async function updateExpenseCategory(id: number, input: unknown): Promise<ActionResult> {
  const no = await denied("admin");
  if (no) return no;
  const { errors, value } = parseExpenseCategory(pickStrings(input, ["name", "hindi"] as const));
  if (Object.keys(errors).length) return { ok: false, errors };
  const [old] = await db.select().from(expenseCategories).where(eq(expenseCategories.id, id));
  if (!old) return { ok: false, errors: { name: "This category was removed. Close and open the list again." } };
  if (await nameTaken(value.name, id)) return taken;

  await db.transaction(async (tx) => {
    await tx.update(expenseCategories).set(value).where(eq(expenseCategories.id, id));
    if (value.name !== old.name) await tx.update(expenses).set({ category: value.name }).where(eq(expenses.category, old.name));
    await audit("update", "expense category", id, `Changed expense category "${old.name}" to "${value.name}"`, tx);
  });
  refresh();
  return { ok: true };
}

/** Entries already saved under the category keep its name. */
export async function deleteExpenseCategory(id: number): Promise<ActionResult> {
  const no = await denied("admin");
  if (no) return no;
  const [row] = await db.delete(expenseCategories).where(eq(expenseCategories.id, id)).returning();
  if (row) await audit("delete", "expense category", row.id, `Removed expense category "${row.name}"`);
  refresh();
  return { ok: true };
}
