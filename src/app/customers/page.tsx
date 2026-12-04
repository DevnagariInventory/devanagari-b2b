import CustomersView from "@/components/customers/CustomersView";
import { listCustomers } from "@/db/queries";
import { requireUser } from "@/lib/auth/current";

export const metadata = { title: "Customers · Devanagari Prakashan" };
export const dynamic = "force-dynamic";

export default async function CustomersPage() {
  await requireUser();
  return <CustomersView customers={await listCustomers()} />;
}
