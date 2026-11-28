"use client";
import { InputControl, ValidationGroup } from "@/components/form-validation";
import { useId, useState } from "react";
import { linkPlatforms, type ExternalLink } from "@urbankind/shared";
import { Select } from "@/components/select";
import { ReportContent } from "@/features/community/report-content";
import { Icon } from "@/components/icons";

export function ExternalLinksEditor({
  initial = [],
  allowMembers = false,
}: {
  initial?: ExternalLink[];
  allowMembers?: boolean;
}) {
  const [links, setLinks] = useState(initial);
  const descriptionId = useId();
  function update(id: string, change: Partial<ExternalLink>) {
    setLinks((previous) =>
      previous.map((link) => (link.id === id ? { ...link, ...change } : link)),
    );
  }
  return (
    <ValidationGroup
      as="fieldset"
      name="links"
      label="Community links"
      value={JSON.stringify(links)}
      className="profile-section"
    >
      <legend>Connect with your community</legend>
      <p className="fine" id={descriptionId}>
        Add up to eight HTTPS links. Check “Publish link” for each link you want to share. These
        open an external service; messages are not synced with UrbanKind.
      </p>
      <InputControl type="hidden" name="links" value={JSON.stringify(links)} />
      {links.map((link, index) => (
        <div className="link-editor-row" key={link.id}>
          <div className="section-head">
            <h3>Link {index + 1}</h3>
            <button
              className="text-link"
              type="button"
              aria-label={`Remove link ${index + 1}`}
              onClick={() => setLinks(links.filter((item) => item.id !== link.id))}
            >
              Remove
            </button>
          </div>
          <div className="form-row">
            <label className="field">
              Platform
              <Select
                aria-label={`Platform for link ${index + 1}`}
                value={link.platform}
                onValueChange={(value) =>
                  update(link.id, { platform: value as ExternalLink["platform"] })
                }
              >
                {Object.entries(linkPlatforms).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            </label>
            <label className="field">
              Label
              <InputControl
                errorName={`links.${index}.label`}
                required
                minLength={2}
                maxLength={60}
                value={link.label}
                placeholder="Join our community"
                onChange={(event) => update(link.id, { label: event.target.value })}
              />
            </label>
          </div>
          <label className="field">
            HTTPS URL
            <InputControl
              errorName={`links.${index}.url`}
              required
              type="url"
              pattern="https://[^\s]+"
              patternMessage="Use an HTTPS URL, such as https://example.com."
              maxLength={500}
              placeholder="https://"
              value={link.url}
              onChange={(event) => update(link.id, { url: event.target.value })}
            />
          </label>
          {allowMembers ? (
            <label className="field">
              Audience
              <Select
                aria-label={`Audience for link ${index + 1}`}
                value={link.audience ?? "public"}
                onValueChange={(value) =>
                  update(link.id, { audience: value as "public" | "members" })
                }
              >
                <option value="public">Everyone</option>
                <option value="members">Organisation members only</option>
              </Select>
            </label>
          ) : null}
          <label className="checkbox-label">
            <InputControl
              type="checkbox"
              checked={link.published}
              onChange={(event) => update(link.id, { published: event.target.checked })}
            />
            Publish link
          </label>
        </div>
      ))}
      <button
        className="btn-quiet btn-small"
        type="button"
        disabled={links.length >= 8}
        onClick={() =>
          setLinks([
            ...links,
            { id: crypto.randomUUID(), platform: "website", label: "", url: "", published: false },
          ])
        }
      >
        <Icon name="plus" />
        Add a link
      </button>
    </ValidationGroup>
  );
}

export function ExternalLinks({
  links,
  target,
}: {
  links: ExternalLink[];
  target?: { kind: "profile_link" | "organisation_link"; ref: string };
}) {
  if (!links.length) return null;
  return (
    <div className="profile-section">
      <h2>Connect with this community</h2>
      <p className="fine">
        Links open external services. Joining a group may share your identity with its members.
      </p>
      <div className="connection-links">
        {links.map((link) => (
          <div key={link.id} className="connection-item">
            <a
              href={link.url}
              target="_blank"
              rel="noopener noreferrer nofollow ugc"
              className="connection-link"
            >
              <span className="feature-icon">
                <Icon name="community" />
              </span>
              <span>
                <strong>{link.label}</strong>
                <small>
                  {linkPlatforms[link.platform]} · {new URL(link.url).hostname}
                </small>
              </span>
              <span aria-hidden="true">↗</span>
            </a>
            {link.audience === "members" ? <small className="pill">Members only</small> : null}
            {target ? <ReportContent target={{ ...target, linkId: link.id }} /> : null}
          </div>
        ))}
      </div>
    </div>
  );
}
