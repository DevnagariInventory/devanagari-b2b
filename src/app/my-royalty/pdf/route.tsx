import { renderToBuffer } from "@react-pdf/renderer";
import { getCompany, pdfResponse } from "@/db/documents";
import { getAuthorStatement } from "@/db/royalty";
import { getUser } from "@/lib/auth/current";
import { today } from "@/lib/date";
import RoyaltyLedgerDocument from "@/lib/pdf/RoyaltyLedgerDocument";
import { statementRange } from "@/lib/statement-range";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** The signed-in author's own statement. There is no author id in the address, so there is nothing to tamper with. */
export async function GET(req: Request) {
  const user = await getUser();
  if (!user || user.role !== "author" || user.authorId === null) return new Response("Forbidden", { status: 403 });

  const sp = new URL(req.url).searchParams;
  const { from, to } = statementRange(sp.get("from"), sp.get("to"));
  const statement = await getAuthorStatement(user.authorId, from, to);
  if (!statement) return new Response("Author not found", { status: 404 });

  const company = await getCompany();
  const pdf = await renderToBuffer(<RoyaltyLedgerDocument statement={statement} company={company} printedOn={today()} />);
  return pdfResponse(pdf, `Royalty-ledger-${statement.author.id}-${to}`, true);
}
