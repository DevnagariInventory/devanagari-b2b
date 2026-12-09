import AuthorsView from "@/components/authors/AuthorsView";
import { listAuthors } from "@/db/queries";
import { listBookTerms } from "@/db/royalty";
import { requireUser } from "@/lib/auth/current";

export const metadata = { title: "Authors · Devanagari Prakashan" };
export const dynamic = "force-dynamic";

export default async function AuthorsPage() {
  const user = await requireUser();
  const [authors, books] = await Promise.all([listAuthors(), listBookTerms()]);
  // Only an admin may change royalty (the server checks again).
  return <AuthorsView authors={authors} books={books} canSetRoyalty={user.role === "admin"} />;
}
