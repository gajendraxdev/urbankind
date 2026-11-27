import { ProfileForm } from "@/components/auth-forms";
import { SiteHeader } from "@/components/site-header";
import { api } from "@/lib/server-api";
import type { Me } from "@/lib/types";
import { redirect } from "next/navigation";

export default async function Onboarding({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string }>;
}) {
  const [{ user }, params] = await Promise.all([api<Me>("/me"), searchParams]);
  if (user?.admin && params.mode !== "community") redirect("/admin");
  return (
    <>
      <SiteHeader />
      <main className="onboarding-wrap product-surface">
        <p className="kicker">A GOOD PLACE TO START</p>
        <h1>Set up your profile</h1>
        <ProfileForm onboarding />
      </main>
    </>
  );
}
