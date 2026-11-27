import { availabilityLabels, type PublicProfile } from "@urbankind/shared";
import { Avatar } from "@/components/avatar";
import { ExternalLinks } from "./external-links";

export function ProfileView({
  profile,
  heading = "h1",
}: {
  profile: PublicProfile;
  heading?: "h1" | "h2";
}) {
  const Heading = heading;
  return (
    <div className="public-profile">
      <div className="panel public-profile-hero">
        <Avatar name={profile.name} src={profile.avatarUrl} className="profile-portrait" />
        <Heading>{profile.name}</Heading>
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
            <h3>Causes I care about</h3>
            <p>{profile.interests}</p>
          </div>
        ) : null}
        {profile.skills.length ? (
          <div className="profile-section">
            <h3>Ways I can help</h3>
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
          <ExternalLinks
            target={{ kind: "profile_link", ref: profile.publicId }}
            links={profile.links}
          />
        </div>
      ) : null}
    </div>
  );
}
