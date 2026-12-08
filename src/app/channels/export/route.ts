import { getChannelReport } from "@/db/channels";
import { denied } from "@/lib/auth/current";
import { clampRange } from "@/lib/channel-math";
import { csvCell, csvResponse } from "@/lib/csv";
import { monthStart, today } from "@/lib/date";
import { isValidDate } from "@/lib/validation-ops";

export const dynamic = "force-dynamic";

const text = (v: string) => csvCell(v, true);
const num = (v: number) => csvCell(v, false);

export async function GET(req: Request) {
  if (await denied("admin")) return new Response("Forbidden", { status: 403 });
  const sp = new URL(req.url).searchParams;
  const f = sp.get("from") ?? "";
  const t = sp.get("to") ?? "";
  const [from, to] = clampRange(isValidDate(f) ? f : monthStart(), isValidDate(t) ? t : today());
  const kind = sp.get("kind") === "books" ? "books" : "days";

  const r = await getChannelReport(from, to);
  // A file with the website figures silently missing would be mistaken for a quiet period.
  if (r.problem) return new Response(`Website figures are not available: ${r.problem}`, { status: 503 });

  let lines: string[];
  if (kind === "books") {
    lines = ["Book,B2B copies,Website copies,Total copies,Website value"];
    for (const b of r.books) lines.push([text(b.title), num(b.b2b), num(b.b2c), num(b.total), num(b.b2cAmount)].join(","));
  } else {
    const web = new Map(r.days.map((d) => [d.date, d]));
    lines = ["Date,Website orders,Website copies,Website sales,Website to bank,B2B to bank,Total to bank,Books sold"];
    for (const d of r.daily) {
      const w = web.get(d.date);
      if (!w && !d.b2b) continue;
      const books = w?.books.map((b) => `${b.title} x ${b.quantity}`).join("; ") ?? "";
      lines.push(
        [text(d.date), num(d.orders), num(w?.copies ?? 0), num(w?.sales ?? 0), num(d.b2c), num(d.b2b),
          num(Math.round((d.b2b + d.b2c) * 100) / 100), text(books)].join(",")
      );
    }
  }
  return csvResponse(`sales-channels-${kind}-${from}-to-${to}`, lines);
}
