import { renderToBuffer } from "@react-pdf/renderer";
import { getCompany, pdfResponse } from "@/db/documents";
import { getAuthorStatement } from "@/db/royalty";
import { denied } from "@/lib/auth/current";
import { today } from "@/lib/date";
import RoyaltyLedgerDocument from "@/lib/pdf/RoyaltyLedgerDocument";
import { statementRange } from "@/lib/statement-range";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: Request, ctx: { params: Promise<{ authorId: string }> }) {
  if (await denied("admin")) return new Response("Forbidden", { status: 403 });
  const { authorId } = await ctx.params;
  const sp = new URL(req.url).searchParams;
  const { from, to } = statementRange(sp.get("from"), sp.get("to"));
  const id = Number(authorId);
  const statement = Number.isInteger(id) && id > 0 ? await getAuthorStatement(id, from, to) : null;
  if (!statement) return new Response("Author not found", { status: 404 });

  const company = await getCompany();
  const pdf = await renderToBuffer(<RoyaltyLedgerDocument statement={statement} company={company} printedOn={today()} />);
  return pdfResponse(pdf, `Royalty-ledger-${statement.author.id}-${to}`, sp.has("download"));
}
