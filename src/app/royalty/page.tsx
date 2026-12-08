import RoyaltyView from "@/components/royalty/RoyaltyView";
import { listProducts } from "@/db/queries";
import { listBookEntries, listBookTerms, listRoyalty, listRoyaltyPayments } from "@/db/royalty";
import { requireAdmin } from "@/lib/auth/current";

export const metadata = { title: "Royalty · Devanagari Prakashan" };
export const dynamic = "force-dynamic";

export default async function RoyaltyPage() {
  await requireAdmin();
  const [rows, payments, entries, books, terms] = await Promise.all([
    listRoyalty(), listRoyaltyPayments(), listBookEntries(), listProducts(), listBookTerms(),
  ]);
  return (
    <RoyaltyView
      rows={rows}
      payments={payments}
      entries={entries}
      terms={terms}
      books={books.map((b) => ({ id: b.id, name: b.name, sku: b.sku, stock: b.stock }))}
    />
  );
}
