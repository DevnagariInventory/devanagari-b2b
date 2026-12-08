// The business runs on Indian time, but the live server's clock is UTC. "Now" and "today" are therefore
// always worked out in IST (UTC+5:30, no daylight saving), never from the machine's own timezone.
const IST_OFFSET_MS = 330 * 60_000;
const istISO = (d: Date) => new Date(d.getTime() + IST_OFFSET_MS).toISOString();

/** The "yyyy-mm-dd" a Date shows on its own calendar. For date pickers, not for finding out today's date. */
export function toISODate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** Today in India. */
export const today = () => istISO(new Date()).slice(0, 10);

/** Indian time as "yyyy-mm-dd hh:mm:ss". */
export const nowStamp = (d = new Date()) => istISO(d).slice(0, 19).replace("T", " ");

/** The moment a `nowStamp` value stands for, in milliseconds. */
export const stampToMs = (stamp: string) => Date.parse(stamp.replace(" ", "T") + "+05:30");

/** Start of the Indian financial year (1 April) that `iso` falls in. */
export function fyStart(iso = today()): string {
  const year = Number(iso.slice(0, 4)) - (iso.slice(5, 7) < "04" ? 1 : 0);
  return `${year}-04-01`;
}

/** First day of the month containing `iso` (or of this month). */
export const monthStart = (iso = today()) => iso.slice(0, 8) + "01";

export const daysAgo = (n: number) =>
  new Date(Date.parse(today() + "T00:00:00Z") - n * 86_400_000).toISOString().slice(0, 10);

/** "18 Sept 2026" from a stored yyyy-mm-dd. */
export function formatDate(iso: string): string {
  return new Date(iso + "T00:00:00Z").toLocaleDateString("en-GB", {
    day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
  });
}
