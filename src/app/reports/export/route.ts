import { getReport } from "@/db/reports";
import { readReportParams } from "@/lib/report-params";
import { denied } from "@/lib/auth/current";
import { csvCell as cell, csvResponse } from "@/lib/csv";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (await denied("admin")) return new Response("Forbidden", { status: 403 });
  const sp = Object.fromEntries(new URL(req.url).searchParams);
  const { type, from, to } = readReportParams(sp);
  const report = await getReport(type, from, to);

  const lines = [report.columns.map((c) => cell(c.label, false)).join(",")];
  for (const row of report.rows) {
    lines.push(report.columns.map((c) => cell(row[c.key], c.type === "text")).join(","));
  }
  if (report.totals) {
    lines.push(
      report.columns.map((c, i) => (i === 0 ? "Total" : cell(report.totals![c.key], false))).join(",")
    );
  }

  const name = report.usesRange ? `${type}-${from}-to-${to}` : `${type}-${to}`;
  return csvResponse(name, lines);
}
