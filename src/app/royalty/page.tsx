import RoyaltyView from "@/components/royalty/RoyaltyView";
import { listProducts } from "@/db/queries";
import { listBookEntries, listRoyalty, listRoyaltyPayments } from "@/db/royalty";
import { requireAdmin } from "@/lib/auth/current";

export const metadata = { title: "Royalty · Devanagari Prakashan" };
export const dynamic = "force-dynamic";

export default async function RoyaltyPage() {
  await requireAdmin();
  const [rows, payments, entries, books] = await Promise.all([
    listRoyalty(), listRoyaltyPayments(), listBookEntries(), listProducts(),
  ]);
  return (
    <RoyaltyView
      rows={rows}
      payments={payments}
      entries={entries}
      books={books.map((b) => ({ id: b.id, name: b.name, sku: b.sku, stock: b.stock }))}
    />
  );
}
