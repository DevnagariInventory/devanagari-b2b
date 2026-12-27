// Reads the website's sales totals (no customer details). Server only: the secret must never reach the browser.

import { cache } from "react";

export interface WebDay { date: string; orders: number; sales: number; online: number; codReceived: number; codPending: number }
export interface WebBookLine { date: string; title: string; isbn: string; quantity: number; amount: number }
export type WebSummary = { ok: true; days: WebDay[]; books: WebBookLine[] } | { ok: false; reason: string };

const fail = (reason: string): WebSummary => ({ ok: false, reason });
const MAX_ROWS = 100000;

// The reply comes from another system, so every value is checked before it is used.
export function amount(v: unknown): number {
  if (typeof v !== "number" || !Number.isFinite(v) || v < 0) throw new Error("bad number");
  return v;
}
export function date(v: unknown): string {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new Error("bad date");
  return v;
}
export const text = (v: unknown) => (typeof v === "string" ? v.slice(0, 300) : "");
export function rows(v: unknown): Record<string, unknown>[] {
  if (!Array.isArray(v) || v.length > MAX_ROWS || v.some((r) => !r || typeof r !== "object")) throw new Error("bad list");
  return v;
}

export function parseWebsiteSummary(body: unknown): WebSummary {
  try {
    const b = body as { version?: unknown; days?: unknown; books?: unknown };
    if (b?.version !== 1) throw new Error("unknown version");
    return {
      ok: true,
      days: rows(b.days).map((d) => ({
        date: date(d.date), orders: amount(d.orders), sales: amount(d.sales), online: amount(d.online),
        codReceived: amount(d.codReceived), codPending: amount(d.codPending),
      })),
      books: rows(b.books).map((l) => ({
        date: date(l.date), title: text(l.title), isbn: text(l.isbn), quantity: amount(l.quantity), amount: amount(l.amount),
      })),
    };
  } catch {
    return fail("The website sent a reply this app could not read.");
  }
}

/**
 * Asks the website for something, with the shared secret. `path` is resolved next to WEBSITE_SUMMARY_URL,
 * so "online" reaches /api/erp/online on the same site.
 */
export async function askWebsite(
  path: string, query: Record<string, string>, timeout = 10000
): Promise<{ ok: true; body: unknown } | { ok: false; reason: string }> {
  const fail = (reason: string) => ({ ok: false as const, reason });
  const address = process.env.WEBSITE_SUMMARY_URL?.trim();
  const secret = process.env.WEBSITE_SUMMARY_SECRET?.trim();
  if (!address || !secret) return fail("The website is not connected yet.");

  let url: URL;
  try {
    url = new URL(address);
  } catch {
    return fail("WEBSITE_SUMMARY_URL is not a valid address.");
  }
  const local = url.hostname === "localhost" || url.hostname === "127.0.0.1";
  if (url.protocol !== "https:" && !local) return fail("WEBSITE_SUMMARY_URL must start with https://");
  url = new URL(path, url);
  for (const [k, v] of Object.entries(query)) url.searchParams.set(k, v);

  try {
    const res = await fetch(url, {
      headers: { authorization: `Bearer ${secret}` },
      cache: "no-store",
      redirect: "error", // never carry the secret on to another address
      signal: AbortSignal.timeout(timeout),
    });
    if (res.status === 401) return fail("The website refused the secret. Check that both sides use the same one.");
    if (!res.ok) return fail(`The website answered with an error (${res.status}).`);
    return { ok: true, body: await res.json() };
  } catch {
    return fail("Could not reach the website just now.");
  }
}

/** Asked only once while a page is being made, even when several parts of it need the same dates. */
export const fetchWebsiteSummary = cache(async (from: string, to: string): Promise<WebSummary> => {
  const res = await askWebsite("summary", { from, to }, 20000); // the whole history takes the website several seconds
  return res.ok ? parseWebsiteSummary(res.body) : fail(res.reason);
});
