import Link from "next/link";
import { type PublicProfile } from "@urbankind/shared";
import { api } from "@/lib/server-api";
import { ProfileView } from "@/features/profiles/profile-view";

export const metadata = { robots: { index: false, follow: false } };

export default async function PublicProfilePage({
  params,
}: {
  params: Promise<{ publicId: string }>;
}) {
  const { publicId } = await params;
  const { profile } = await api<{ profile: PublicProfile }>(
    `/people/${encodeURIComponent(publicId)}`,
  );
  return (
    <div className="public-profile">
      <Link className="text-link" href="/feed">
        Back to your community
      </Link>
      <ProfileView profile={profile} />
    </div>
  );
}
