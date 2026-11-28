"use client";
import { InputControl } from "@/components/form-validation";
import { useState } from "react";
import type { ProfilePrivacy } from "@urbankind/shared";
import { ActionForm } from "@/components/forms";
import { Select } from "@/components/select";
import { usePlatform } from "@/components/provider";
import { api } from "@/lib/api";
import type { Me } from "@/lib/types";

export function ProfilePrivacyForm() {
  const { user, refresh } = usePlatform();
  const [base, setBase] = useState<ProfilePrivacy>({
    visibility: user?.profile.visibility ?? "private",
    showCommunity: user?.profile.showCommunity ?? false,
  });
  const [conflict, setConflict] = useState(false),
    [version, setVersion] = useState(0),
    [loading, setLoading] = useState(false),
    [error, setError] = useState("");
  if (!user) return null;
  async function reload() {
    setLoading(true);
    setError("");
    try {
      const me = await api<Me>("/me");
      if (!me.user) throw new Error("Sign in again to load privacy settings.");
      setBase({
        visibility: me.user.profile.visibility,
        showCommunity: me.user.profile.showCommunity,
      });
      setVersion((v) => v + 1);
      setConflict(false);
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not reload privacy settings.");
    } finally {
      setLoading(false);
    }
  }
  return (
    <>
      {conflict ? (
        <div className="banner bad" role="alert">
          <p>Privacy settings changed in another tab. Reload the latest settings before saving.</p>
          <button
            type="button"
            className="text-link"
            disabled={loading}
            onClick={() => void reload()}
          >
            Reload privacy settings
          </button>
        </div>
      ) : null}
      {error ? (
        <p className="banner bad" role="alert">
          {error}
        </p>
      ) : null}
      <ActionForm
        key={version}
        disabled={loading}
        title="Profile visibility"
        description="Public profiles share your bio, causes, skills, languages and published links. Your name and photo appear beside your public comments and replies even when your profile is private. Your login email and neighbourhood stay private."
        path="/me/profile/privacy"
        method="PATCH"
        button="Save privacy settings"
        onConflict={() => setConflict(true)}
        encode={(form) => ({
          expected: base,
          privacy: {
            visibility: form.get("visibility"),
            showCommunity: form.get("showCommunity") === "on",
          },
        })}
        onSaved={(result) => {
          setBase(result.privacy as ProfilePrivacy);
          void refresh();
        }}
      >
        <label className="field">
          Who can view your profile?
          <Select name="visibility" aria-label="Profile visibility" defaultValue={base.visibility}>
            <option value="private">Only me</option>
            <option value="public">Anyone with the link</option>
          </Select>
        </label>
        <label className="checkbox-label">
          <InputControl type="checkbox" name="showCommunity" defaultChecked={base.showCommunity} />
          Show my approximate community on my public profile
        </label>
      </ActionForm>
    </>
  );
}
