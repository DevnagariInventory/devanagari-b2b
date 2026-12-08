import { asc } from "drizzle-orm";
import UsersView from "@/components/users/UsersView";
import { db } from "@/db";
import { authors, users } from "@/db/schema";
import { requireAdmin } from "@/lib/auth/current";
import { nowStamp } from "@/lib/date";

export const metadata = { title: "Users · Devanagari Prakashan" };
export const dynamic = "force-dynamic";

export default async function UsersPage() {
  const me = await requireAdmin();
  const [rows, writers] = await Promise.all([
    db.select().from(users).orderBy(asc(users.name)),
    db.select({ id: authors.id, name: authors.name }).from(authors).orderBy(asc(authors.name)),
  ]);
  const now = nowStamp();
  return (
    <UsersView
      meId={me.id}
      authors={writers}
      users={rows.map((u) => ({
        id: u.id, name: u.name, username: u.username, email: u.email, role: u.role, authorId: u.authorId, active: u.active, lastLoginAt: u.lastLoginAt,
        locked: u.lockedUntil > now, // five wrong passwords
      }))}
    />
  );
}
