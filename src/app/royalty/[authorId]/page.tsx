import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { ArrowLeft, Download } from "lucide-react";
import PageHeader, { outlineBtn, primaryBtn, selectCls } from "@/components/ui/PageHeader";
import { db } from "@/db";
import { authors } from "@/db/schema";
import { requireAdmin } from "@/lib/auth/current";
import { statementRange } from "@/lib/statement-range";

export const dynamic = "force-dynamic";

export default async function AuthorLedgerPage({
  params, searchParams,
}: {
  params: Promise<{ authorId: string }>;
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  await requireAdmin();
  const id = Number((await params).authorId);
  const [author] = Number.isInteger(id) && id > 0 ? await db.select().from(authors).where(eq(authors.id, id)) : [];
  if (!author) notFound();
  const sp = await searchParams;
  const { from, to } = statementRange(sp.from, sp.to);
  const pdfUrl = `/royalty/${id}/pdf?from=${from}&to=${to}`;

  return (
    <div className="space-y-4">
      <Link href="/royalty" className="flex w-fit items-center gap-2 text-base text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-5 w-5" />
        Back
      </Link>
      <PageHeader eyebrow="Royalty & stock ledger" title={author.name}>
        <form className="flex flex-wrap items-center gap-2">
          <input type="date" name="from" defaultValue={from} aria-label="From date" className={selectCls} />
          <input type="date" name="to" defaultValue={to} aria-label="To date" className={selectCls} />
          <button type="submit" className={outlineBtn}>Show</button>
        </form>
        <a href={`${pdfUrl}&download=1`} className={primaryBtn}>
          <Download className="h-5 w-5" />
          Download
        </a>
      </PageHeader>
      {/* The preview is the real PDF, so what you see here is exactly what gets downloaded. */}
      <iframe
        key={pdfUrl}
        title={`Royalty ledger for ${author.name}`}
        src={`${pdfUrl}#navpanes=0&view=FitH`}
        className="block h-[75vh] min-h-[500px] w-full rounded-lg border border-border bg-white shadow-lg"
      />
    </div>
  );
}
