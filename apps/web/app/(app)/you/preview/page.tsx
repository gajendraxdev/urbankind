import Link from "next/link";
import type { PublicProfile } from "@urbankind/shared";
import { api } from "@/lib/server-api";
import { ProfileView } from "@/features/profiles/profile-view";

export const metadata = { title: "Profile preview", robots: { index: false, follow: false } };
export default async function ProfilePreview() {
  const { profile } = await api<{ profile: PublicProfile }>("/me/profile/preview");
  return (
    <>
      <Link className="text-link" href="/settings?section=Edit%20profile">
        Back to Edit profile
      </Link>
      <div className="section-head">
        <h1>Profile preview</h1>
        <p className="fine">Only you can see this preview.</p>
      </div>
      <ProfileView profile={profile} heading="h2" />
    </>
  );
}
