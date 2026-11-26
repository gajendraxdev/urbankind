"use client";
import { uploadImage } from "@/lib/upload";
import { api, ApiError } from "@/lib/api";
import { usePathname, useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Icon } from "./icons";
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
}) {
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [error, setError] = useState(false),
    router = useRouter(),
    pathname = usePathname();
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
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
      setMessage(e instanceof Error ? e.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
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
      <fieldset disabled={busy} style={{ display: "contents" }}>
        {children}
        <button type="submit" className="btn" disabled={busy}>
          {busy ? "Saving…" : button}
        </button>
      </fieldset>
      {message ? (
        <p className={`banner ${error ? "bad" : ""}`} role={error ? "alert" : "status"}>
          {message}
        </p>
      ) : null}
    </form>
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
}: {
  label: string;
  name: string;
  type?: string;
  placeholder?: string;
  required?: boolean;
  defaultValue?: string | number;
  minLength?: number;
  maxLength?: number;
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
}: {
  label: string;
  name: string;
  defaultValue?: string;
  placeholder?: string;
  minLength?: number;
  maxLength?: number;
}) {
  return (
    <label className="field">
      {label}
      <textarea
        name={name}
        defaultValue={defaultValue}
        required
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
}: {
  name?: string;
  label?: string;
  required?: boolean;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [key, setKey] = useState(""),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  async function upload(file?: File) {
    if (!file) return;
    setBusy(true);
    setMessage("");
    setKey("");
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
      setBusy(false);
    }
  }
  return (
    <div>
      <label className="upload-zone">
        <Icon name="upload" />
        <strong>{label}</strong>
        <small>JPEG, PNG or WebP · Up to 5 MB · Public image</small>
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
          onClick={() => {
            setKey("");
            setMessage("");
            if (fileInput.current) {
              fileInput.current.value = "";
              fileInput.current.setCustomValidity("");
            }
          }}
        >
          Remove photo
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
