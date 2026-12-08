import { asc, desc } from "drizzle-orm";
import ExpensesView from "@/components/expenses/ExpensesView";
import { db } from "@/db";
import { expenseCategories, expenses } from "@/db/schema";
import { requireAdmin } from "@/lib/auth/current";

export const metadata = { title: "Expenses · Devanagari Prakashan" };
export const dynamic = "force-dynamic";

export default async function ExpensesPage() {
  await requireAdmin();
  const [rows, categories] = await Promise.all([
    db.select().from(expenses).orderBy(desc(expenses.date), desc(expenses.id)),
    db.select().from(expenseCategories).orderBy(asc(expenseCategories.sortOrder), asc(expenseCategories.id)),
  ]);
  return <ExpensesView expenses={rows} categoryList={categories} />;
}
