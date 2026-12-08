import { redirect } from "next/navigation";
import LoginForm from "@/components/auth/LoginForm";
import { homeFor } from "@/lib/auth/access";
import { getUser } from "@/lib/auth/current";

export const metadata = { title: "Sign in · Devanagari Prakashan" };
export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const user = await getUser();
  if (user) redirect(homeFor(user.role));
  const { next } = await searchParams;
  return <LoginForm next={next ?? "/"} />;
}
