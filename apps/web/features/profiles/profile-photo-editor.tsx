"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { PersonalProfile } from "@urbankind/shared";
import { Avatar } from "@/components/avatar";
import { usePlatform } from "@/components/provider";
import { api, ApiError } from "@/lib/api";
import { uploadImage, type UploadStage } from "@/lib/upload";
import type { Me } from "@/lib/types";

type Attempt = { file?: File; key?: string; expectedAvatar: string };
type Stage = UploadStage | "saving" | "loading" | "idle";
const stageLabels: Record<Stage, string> = {
  idle: "",
  preparing: "Preparing upload…",
  uploading: "Uploading and preparing photo…",
  processing: "Preparing photo…",
  saving: "Saving profile photo…",
  loading: "Loading current photo…",
};

export function ProfilePhotoEditor() {
  const { user, refresh } = usePlatform();
  const [stage, setStage] = useState<Stage>("idle"),
    [message, setMessage] = useState(""),
    [error, setError] = useState(false),
    [conflict, setConflict] = useState(false),
    [signedOut, setSignedOut] = useState(false);
  const [photo, setPhoto] = useState(user?.profile.avatarUrl ?? null);
  const input = useRef<HTMLInputElement>(null),
    attempt = useRef<Attempt | null>(null),
    current = useRef(user?.profile.avatar ?? ""),
    running = useRef(false),
    controller = useRef<AbortController | null>(null),
    mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      controller.current?.abort();
    };
  }, []);
  useEffect(() => {
    if (!running.current) {
      current.current = user?.profile.avatar ?? "";
      setPhoto(user?.profile.avatarUrl ?? null);
    }
  }, [user?.profile.avatar, user?.profile.avatarUrl]);
  if (!user) return null;
  const busy = stage !== "idle";
  async function save(change: Attempt) {
    if (running.current) return;
    running.current = true;
    attempt.current = change;
    controller.current = new AbortController();
    setError(false);
    setConflict(false);
    setSignedOut(false);
    setMessage("");
    setStage(change.file && !change.key ? "preparing" : "saving");
    try {
      if (change.file && !change.key) {
        const uploaded = await uploadImage(change.file, {
          signal: controller.current.signal,
          onStage: (next) => {
            if (mounted.current) setStage(next);
          },
        });
        change.key = uploaded.key;
      }
      if (mounted.current) setStage("saving");
      const result = await api<{ profile: PersonalProfile }>("/me/profile/photo", {
        method: "PATCH",
        signal: controller.current.signal,
        body: JSON.stringify({ avatar: change.key ?? "", expectedAvatar: change.expectedAvatar }),
      });
      if (!mounted.current) return;
      current.current = result.profile.avatar;
      setPhoto(result.profile.avatarUrl);
      attempt.current = null;
      setMessage(result.profile.avatar ? "Profile photo updated." : "Profile photo removed.");
      await refresh();
    } catch (e) {
      if (!mounted.current) return;
      setError(true);
      setConflict(e instanceof ApiError && e.status === 409);
      setSignedOut(e instanceof ApiError && e.status === 401);
      setMessage(
        e instanceof ApiError
          ? e.message
          : e instanceof Error && ["AbortError", "TimeoutError"].includes(e.name)
            ? "The photo change timed out. Please retry."
            : e instanceof TypeError
              ? "We couldn’t finish this photo change. Check your connection and retry."
              : e instanceof Error
                ? e.message
                : "Couldn’t confirm the photo change. Retry to finish.",
      );
    } finally {
      running.current = false;
      if (mounted.current) setStage("idle");
      if (input.current) input.current.value = "";
    }
  }
  async function loadCurrent() {
    setStage("loading");
    try {
      const me = await api<Me>("/me");
      if (!me.user) throw new Error("Sign in again to change your photo.");
      current.current = me.user.profile.avatar;
      setPhoto(me.user.profile.avatarUrl);
      attempt.current = null;
      setConflict(false);
      setError(false);
      setMessage("Current photo loaded. Choose a photo to replace it.");
      await refresh();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Could not load your photo.");
      setError(true);
    } finally {
      setStage("idle");
    }
  }
  return (
    <section className="panel photo-editor" aria-labelledby="profile-photo-title">
      <Avatar name={user.name} src={photo} className="photo-editor-avatar" />
      <div className="photo-editor-controls">
        <h2 id="profile-photo-title">Profile photo</h2>
        <p className="fine">Photo changes save automatically.</p>
        <div className="photo-editor-actions">
          <button
            type="button"
            className="btn-quiet btn-small"
            disabled={busy}
            onClick={() => input.current?.click()}
          >
            {photo ? "Change photo" : "Add photo"}
          </button>
          {photo ? (
            <button
              type="button"
              className="text-link"
              disabled={busy}
              onClick={() => void save({ key: "", expectedAvatar: current.current })}
            >
              Remove photo
            </button>
          ) : null}
        </div>
        <input
          ref={input}
          hidden
          tabIndex={-1}
          type="file"
          aria-label="Choose profile photo"
          accept="image/jpeg,image/png,image/webp"
          disabled={busy}
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void save({ file, expectedAvatar: current.current });
          }}
        />
        <small className="fine">JPEG, PNG or WebP · Up to 5 MB</small>
        <div
          className={`photo-editor-status${error ? " is-error" : ""}`}
          role={error ? "alert" : "status"}
          aria-live="polite"
        >
          {busy ? (
            <>
              <span className="photo-progress" aria-hidden="true" />
              {stageLabels[stage]}
            </>
          ) : (
            message
          )}
          {error && !busy ? (
            signedOut ? (
              <Link href="/login?next=%2Fsettings">Sign in again</Link>
            ) : conflict ? (
              <button type="button" className="text-link" onClick={() => void loadCurrent()}>
                Load current photo
              </button>
            ) : (
              <button
                type="button"
                className="text-link"
                onClick={() => {
                  if (attempt.current) void save(attempt.current);
                }}
              >
                Retry photo change
              </button>
            )
          ) : null}
        </div>
      </div>
    </section>
  );
}
