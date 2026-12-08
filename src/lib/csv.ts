/** A CSV cell. Text starting with = + - @ is prefixed so spreadsheets don't run it as a formula. */
export function csvCell(value: string | number | undefined, isText: boolean): string {
  if (value === undefined) return "";
  let s = String(value);
  if (isText && /^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** A CSV download. The BOM makes Excel read Hindi titles correctly. */
export function csvResponse(name: string, lines: string[]): Response {
  return new Response("﻿" + lines.join("\r\n") + "\r\n", {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
