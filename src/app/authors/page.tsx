import AuthorsView from "@/components/authors/AuthorsView";
import { listAuthors } from "@/db/queries";
import { requireUser } from "@/lib/auth/current";

export const metadata = { title: "Authors · Devanagari Prakashan" };
export const dynamic = "force-dynamic";

export default async function AuthorsPage() {
  await requireUser();
  return <AuthorsView authors={await listAuthors()} />;
}
