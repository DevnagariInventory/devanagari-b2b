import CategoriesView from "@/components/categories/CategoriesView";
import { listCategories } from "@/db/queries";
import { requireUser } from "@/lib/auth/current";

export const metadata = { title: "Categories · Devanagari Prakashan" };
export const dynamic = "force-dynamic";

export default async function CategoriesPage() {
  await requireUser();
  return <CategoriesView categories={await listCategories()} />;
}
