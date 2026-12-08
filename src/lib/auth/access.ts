// Who may open what. Pure (no server imports), so the proxy, the sidebar and the pages all use the same rules.

export type Role = "admin" | "staff" | "author";

/** The only page an author login can open (with its PDF). */
export const AUTHOR_HOME = "/my-royalty";
export const homeFor = (role: Role) => (role === "author" ? AUTHOR_HOME : "/");

/** Pages only an admin may open. Everything else is open to admins and staff. */
export const ADMIN_ONLY_PREFIXES = [
  "/analytics", "/channels", "/royalty", "/expenses", "/printing", "/printing-press", "/print-orders",
  "/reports", "/audit-logs", "/settings", "/users",
];

export function canOpen(role: Role, pathname: string): boolean {
  if (role === "admin") return true;
  const within = (p: string) => pathname === p || pathname.startsWith(p + "/");
  // Authors are outsiders: everything is closed to them unless listed here.
  if (role === "author") return within(AUTHOR_HOME);
  return !ADMIN_ONLY_PREFIXES.some(within);
}

/** Where to go after signing in: only same-site paths, never an outside address. */
export function safeNext(next: string | null | undefined): string {
  return next && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/login") ? next : "/";
}
