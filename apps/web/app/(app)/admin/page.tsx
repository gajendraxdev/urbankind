import { Admin } from "@/features/admin/admin";
import { api } from "@/lib/server-api";
import type { Me } from "@/lib/types";
import { notFound, redirect } from "next/navigation";

export default async function AdminPage() {
  const { user } = await api<Me>("/me");
  if (!user) redirect("/login?next=%2Fadmin");
  if (!user.admin) notFound();
  return <Admin />;
}
