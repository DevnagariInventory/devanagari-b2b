import { fyStart, today } from "./date";
import { isValidDate } from "./validation-ops";

/**
 * The months and financial years a statement can be downloaded for, newest first: from the first record to today,
 * at most two years of months and ten financial years.
 */
export function statementPeriods(firstDate: string | null, now: string) {
  const first = firstDate && firstDate < now ? firstDate : now;
  const months: { label: string; from: string; to: string }[] = [];
  for (let y = Number(now.slice(0, 4)), m = Number(now.slice(5, 7)); months.length < 24; m === 1 ? (y--, (m = 12)) : m--) {
    const key = `${y}-${String(m).padStart(2, "0")}`;
    if (key < first.slice(0, 7)) break;
    const end = `${key}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, "0")}`;
    const label = new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" });
    months.push({ label, from: `${key}-01`, to: end > now ? now : end });
  }

  const fyOf = (date: string) => Number(date.slice(0, 4)) - (date.slice(5, 7) < "04" ? 1 : 0);
  const years: { label: string; from: string; to: string }[] = [];
  for (let y = fyOf(now); y >= fyOf(first) && years.length < 10; y--) {
    const end = `${y + 1}-03-31`;
    years.push({ label: `${y}-${String((y + 1) % 100).padStart(2, "0")}`, from: `${y}-04-01`, to: end > now ? now : end });
  }
  return { months, years };
}

/** The period asked for in the address bar; falls back to this financial year up to today. */
export function statementRange(from?: string | null, to?: string | null) {
  const a = from && isValidDate(from) && from >= "2000-01-01" ? from : fyStart();
  const b = to && isValidDate(to) && to <= "2100-12-31" ? to : today();
  return a <= b ? { from: a, to: b } : { from: b, to: a };
}
