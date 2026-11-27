import Link from "next/link";
import { availabilityLabels, type PublicProfile } from "@urbankind/shared";
import { api } from "@/lib/server-api";
import { ExternalLinks } from "@/features/profiles/external-links";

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
      <div className="panel public-profile-hero">
        <span className="kicker">ONE NEIGHBOUR. MANY POSSIBILITIES.</span>
        {profile.avatarUrl ? (
          <img className="profile-portrait" src={profile.avatarUrl} alt={profile.name} />
        ) : (
          <span className="avatar profile-portrait">{profile.name[0]?.toUpperCase()}</span>
        )}
        <h1>{profile.name}</h1>
        {profile.community ? (
          <p className="muted">
            {profile.community.name}, {profile.community.region}
          </p>
        ) : null}
        {profile.bio ? (
          <p className="lede profile-text">{profile.bio}</p>
        ) : (
          <p className="muted">Part of the UrbanKind community.</p>
        )}
        {profile.interests ? (
          <div className="profile-section">
            <h2>Causes I care about</h2>
            <p>{profile.interests}</p>
          </div>
        ) : null}
        {profile.skills.length ? (
          <div className="profile-section">
            <h2>Ways I can help</h2>
            <div className="pills">
              {profile.skills.map((skill) => (
                <span key={skill} className="pill">
                  {skill}
                </span>
              ))}
            </div>
          </div>
        ) : null}
        {profile.languages.length ? (
          <p className="fine">Languages: {profile.languages.join(", ")}</p>
        ) : null}
        {profile.availability !== "not_specified" ? (
          <p className="fine">Available: {availabilityLabels[profile.availability]}</p>
        ) : null}
      </div>
      {profile.links.length ? (
        <div className="panel">
          <ExternalLinks target={{ kind: "profile_link", ref: publicId }} links={profile.links} />
        </div>
      ) : null}
    </div>
  );
}
