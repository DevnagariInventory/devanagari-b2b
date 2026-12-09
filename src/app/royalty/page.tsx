import { after } from "next/server";
import RoyaltyView from "@/components/royalty/RoyaltyView";
import { listProducts } from "@/db/queries";
import { listBookEntries, listBookTerms, listRoyalty, listRoyaltyPayments } from "@/db/royalty";
import { lastWebsiteSync, syncWebsiteIfStale } from "@/db/website-sync";
import { requireAdmin } from "@/lib/auth/current";

export const metadata = { title: "Royalty · Devanagari Prakashan" };
export const dynamic = "force-dynamic";

export default async function RoyaltyPage() {
  await requireAdmin();
  after(syncWebsiteIfStale); // after the page is sent, so opening it never waits for the website
  const [rows, payments, entries, books, terms, website] = await Promise.all([
    listRoyalty(), listRoyaltyPayments(), listBookEntries(), listProducts(), listBookTerms(),
    lastWebsiteSync().catch(() => null),
  ]);
  return (
    <RoyaltyView
      website={website}
      rows={rows}
      payments={payments}
      entries={entries}
      terms={terms}
      books={books.map((b) => ({ id: b.id, name: b.name, sku: b.sku, stock: b.stock }))}
    />
  );
}
