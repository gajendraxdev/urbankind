"use client";
import { uploadImage } from "@/lib/upload";
import { api, ApiError } from "@/lib/api";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useId, useRef, useState } from "react";
import { Icon } from "./icons";
const UploadStatus = createContext<((id: string, pending: boolean) => void) | null>(null);
export function ActionForm({
  title,
  description,
  path,
  method = "POST",
  children,
  encode,
  button = "Save changes",
  onSaved,
  redirect,
  disabled = false,
}: {
  title?: string;
  description?: string;
  path: string;
  method?: string;
  children: React.ReactNode;
  encode?: (f: FormData) => unknown;
  button?: string;
  onSaved?: (r: Record<string, unknown>) => void;
  redirect?: string;
  disabled?: boolean;
}) {
  const [busy, setBusy] = useState(false),
    [uploads, setUploads] = useState<Set<string>>(new Set()),
    [message, setMessage] = useState(""),
    [error, setError] = useState(false),
    router = useRouter(),
    pathname = usePathname();
  const uploadsRef = useRef(new Set<string>());
  function uploadStatus(id: string, pending: boolean) {
    if (pending) uploadsRef.current.add(id);
    else uploadsRef.current.delete(id);
    setUploads(new Set(uploadsRef.current));
  }
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (disabled || busy) return;
    if (uploadsRef.current.size) {
      setError(true);
      setMessage("Wait for your photo uploads to finish before saving.");
      return;
    }
    setBusy(true);
    setError(false);
    setMessage("");
    try {
      const f = new FormData(e.currentTarget),
        result = await api<Record<string, unknown>>(path, {
          method,
          body: JSON.stringify(encode ? encode(f) : Object.fromEntries(f)),
        });
      setMessage("Saved successfully.");
      onSaved?.(result);
      if (redirect) router.push(redirect.replace(":slug", String(result.slug ?? "")));
      router.refresh();
    } catch (e) {
      if (e instanceof ApiError && e.status === 401)
        router.push(`/login?next=${encodeURIComponent(pathname)}`);
      setError(true);
      const fields =
        e instanceof ApiError
          ? Object.entries(e.details?.fieldErrors ?? {}).flatMap(([field, errors]) =>
              errors.slice(0, 2).map((message) => `${field}: ${message}`),
            )
          : [];
      setMessage(
        fields.length
          ? fields.slice(0, 8).join(" · ")
          : e instanceof Error
            ? e.message
            : "Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <UploadStatus.Provider value={uploadStatus}>
      <form className="panel form-stack" onSubmit={submit}>
        {title ? (
          <div className="form-heading">
            <Icon name="spark" />
            <div>
              <h2>{title}</h2>
              {description ? <p className="muted">{description}</p> : null}
            </div>
          </div>
        ) : null}
        <fieldset disabled={busy || disabled} style={{ display: "contents" }}>
          {children}
          <button type="submit" className="btn" disabled={busy || disabled || uploads.size > 0}>
            {busy ? "Saving…" : uploads.size ? "Uploading photos…" : button}
          </button>
        </fieldset>
        {message ? (
          <p className={`banner ${error ? "bad" : ""}`} role={error ? "alert" : "status"}>
            {message}
          </p>
        ) : null}
      </form>
    </UploadStatus.Provider>
  );
}
export function TextField({
  label,
  name,
  type = "text",
  placeholder,
  required = true,
  defaultValue,
  minLength,
  maxLength = 300,
  min,
  max,
  step,
}: {
  label: string;
  name: string;
  type?: string;
  placeholder?: string;
  required?: boolean;
  defaultValue?: string | number;
  minLength?: number;
  maxLength?: number;
  min?: number;
  max?: number;
  step?: number;
}) {
  return (
    <label className="field">
      {label}
      <input
        name={name}
        type={type}
        required={required}
        defaultValue={defaultValue}
        placeholder={placeholder}
        minLength={minLength}
        maxLength={maxLength}
        min={min}
        max={max}
        step={step}
      />
    </label>
  );
}
export function TextArea({
  label,
  name,
  defaultValue,
  placeholder,
  minLength = 20,
  maxLength = 2000,
  required = true,
}: {
  label: string;
  name: string;
  defaultValue?: string;
  placeholder?: string;
  minLength?: number;
  maxLength?: number;
  required?: boolean;
}) {
  return (
    <label className="field">
      {label}
      <textarea
        name={name}
        defaultValue={defaultValue}
        required={required}
        minLength={minLength}
        maxLength={maxLength}
        placeholder={placeholder}
      />
    </label>
  );
}
export function UploadField({
  name = "photo",
  label = "Add a photo",
  required = false,
  defaultValue = "",
}: {
  name?: string;
  label?: string;
  required?: boolean;
  defaultValue?: string;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const id = useId();
  const status = useContext(UploadStatus);
  const statusRef = useRef(status);
  statusRef.current = status;
  useEffect(
    () => () => {
      statusRef.current?.(id, false);
    },
    [id],
  );
  const [key, setKey] = useState(defaultValue),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  async function upload(file?: File) {
    if (!file) return;
    setBusy(true);
    statusRef.current?.(id, true);
    setMessage("");
    fileInput.current?.setCustomValidity("Please wait for the photo upload to finish.");
    try {
      const result = await uploadImage(file);
      setKey(result.key);
      fileInput.current?.setCustomValidity("");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Could not upload.");
      fileInput.current?.setCustomValidity(
        "The photo did not upload. Choose another photo or remove it.",
      );
    } finally {
      statusRef.current?.(id, false);
      setBusy(false);
    }
  }
  return (
    <div>
      {key ? (
        <img
          className="profile-image-preview"
          src={key.startsWith("https://") ? key : `/media/${key}`}
          alt={`${label} preview`}
        />
      ) : null}
      <label className="upload-zone">
        <Icon name="upload" />
        <strong>{label}</strong>
        <small>JPEG, PNG or WebP · Up to 5 MB</small>
        <input
          ref={fileInput}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          required={required && !key}
          disabled={busy}
          onChange={(e) => void upload(e.target.files?.[0])}
        />
      </label>
      <input type="hidden" name={name} value={key} />
      {(key || message) && !busy ? (
        <button
          type="button"
          className="text-link"
          aria-label={message ? "Discard failed upload" : `Remove ${label.toLowerCase()}`}
          onClick={() => {
            if (!message) setKey("");
            setMessage("");
            if (fileInput.current) {
              fileInput.current.value = "";
              fileInput.current.setCustomValidity("");
            }
          }}
        >
          {message ? "Discard failed upload" : "Remove photo"}
        </button>
      ) : null}
      {busy ? (
        <p className="fine" role="status">
          Processing your photo…
        </p>
      ) : key ? (
        <p className="inline-message">Photo uploaded and ready.</p>
      ) : null}
      {message ? (
        <p className="banner bad" role="alert">
          {message}
        </p>
      ) : null}
    </div>
  );
}
