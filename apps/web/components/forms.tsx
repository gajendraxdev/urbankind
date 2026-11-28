"use client";
import { uploadImage } from "@/lib/upload";
import { api, ApiError } from "@/lib/api";
import { signInHref } from "@/lib/sign-in-redirect";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useId, useRef, useState } from "react";
import { Icon } from "./icons";
import { ContextHelp } from "./context-help";
import { Photo } from "./photo";
import { CollectionRefresh } from "./collection-refresh";
import {
  ValidatedForm,
  InputControl,
  TextAreaControl,
  useFormValidation,
  type ValidationController,
} from "./form-validation";
const UploadStatus = createContext<((id: string, pending: boolean) => void) | null>(null);
export function ActionForm({
  title,
  ariaLabel,
  description,
  path,
  method = "POST",
  children,
  encode,
  button = "Save changes",
  onSaved,
  onConflict,
  onAccessDenied,
  redirect,
  disabled = false,
  stickyActions = false,
}: {
  title?: string;
  ariaLabel?: string;
  description?: string;
  path: string;
  method?: string;
  children: React.ReactNode;
  encode?: (f: FormData) => unknown;
  button?: string;
  onSaved?: (r: Record<string, unknown>) => void;
  onConflict?: () => void;
  onAccessDenied?: (error: ApiError) => void;
  redirect?: string;
  disabled?: boolean;
  stickyActions?: boolean;
}) {
  const [busy, setBusy] = useState(false),
    [uploads, setUploads] = useState<Set<string>>(new Set()),
    [message, setMessage] = useState(""),
    [error, setError] = useState(false),
    router = useRouter(),
    pathname = usePathname();
  const uploadsRef = useRef(new Set<string>());
  const refreshCollection = useContext(CollectionRefresh);
  const feedback = useRef<HTMLDivElement>(null);
  const [fieldMessages, setFieldMessages] = useState<string[]>([]);
  const [hasFieldErrors, setHasFieldErrors] = useState(false);
  useEffect(() => {
    if (error && message && !hasFieldErrors) feedback.current?.focus();
  }, [error, message, hasFieldErrors]);
  function uploadStatus(id: string, pending: boolean) {
    if (pending) uploadsRef.current.add(id);
    else uploadsRef.current.delete(id);
    setUploads(new Set(uploadsRef.current));
  }
  async function submit(e: React.FormEvent<HTMLFormElement>, validation: ValidationController) {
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
    setFieldMessages([]);
    setHasFieldErrors(false);
    const formElement = e.currentTarget;
    const signIn = signInHref(pathname, window.location.search);
    try {
      const f = new FormData(e.currentTarget),
        result = await api<Record<string, unknown>>(path, {
          method,
          body: JSON.stringify(encode ? encode(f) : Object.fromEntries(f)),
        });
      setMessage("Saved successfully.");
      if (refreshCollection) await refreshCollection();
      onSaved?.(result);
      if (redirect) router.push(redirect.replace(":slug", String(result.slug ?? "")));
      if (!refreshCollection) router.refresh();
    } catch (e) {
      const mapped = validation.showServerErrors(e);
      setHasFieldErrors(mapped);
      if (e instanceof ApiError && e.status === 409) onConflict?.();
      if (e instanceof ApiError && [401, 403, 404].includes(e.status)) onAccessDenied?.(e);
      if (e instanceof ApiError && e.status === 401) router.push(signIn);
      setError(true);
      const fields =
        e instanceof ApiError
          ? Object.entries(e.details?.fieldErrors ?? {}).flatMap(([field, errors]) =>
              errors.slice(0, 2).map((message) => {
                const control = formElement.elements.namedItem(field);
                const label =
                  control instanceof HTMLInputElement ||
                  control instanceof HTMLTextAreaElement ||
                  control instanceof HTMLSelectElement
                    ? control.labels?.[0]?.firstChild?.textContent?.trim()
                    : null;
                return `${label || field.replace(/[_-]/g, " ")}: ${message}`;
              }),
            )
          : [];
      setFieldMessages(mapped ? [] : fields.slice(0, 8));
      setMessage(
        mapped
          ? "Please check the highlighted fields."
          : fields.length
            ? "Check the following details and try again."
            : e instanceof Error
              ? e.message
              : "Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  const submitButton = (
    <button type="submit" className="btn" disabled={busy || disabled || uploads.size > 0}>
      {busy ? "Saving…" : uploads.size ? "Uploading photos…" : button}
    </button>
  );
  const feedbackMessage =
    message && !(error && hasFieldErrors) ? (
      <div
        ref={feedback}
        tabIndex={error ? -1 : undefined}
        className={`banner ${error ? "bad" : ""}`}
        role={error ? "alert" : "status"}
      >
        <p>{message}</p>
        {fieldMessages.length ? (
          <ul>
            {fieldMessages.map((field, index) => (
              <li key={index}>{field}</li>
            ))}
          </ul>
        ) : null}
      </div>
    ) : null;
  return (
    <UploadStatus.Provider value={uploadStatus}>
      <ValidatedForm className="panel form-stack" aria-label={ariaLabel ?? title} onSubmit={submit}>
        {title ? (
          <div className="form-heading">
            <Icon name="spark" />
            <div>
              <div className="heading-title-row">
                <h2>{title}</h2>
                {description ? (
                  <ContextHelp label={`About ${title}`}>
                    <p>{description}</p>
                  </ContextHelp>
                ) : null}
              </div>
            </div>
          </div>
        ) : null}
        <fieldset disabled={busy || disabled} style={{ display: "contents" }}>
          {children}
          {!stickyActions ? submitButton : null}
        </fieldset>
        {stickyActions ? (
          <div className="profile-save-bar">
            {submitButton}
            {feedbackMessage}
          </div>
        ) : (
          feedbackMessage
        )}
      </ValidatedForm>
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
      <InputControl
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
      <TextAreaControl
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
  const validation = useFormValidation();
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
      validation?.clearField(id);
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
        <Photo
          className="profile-image-preview"
          src={key.startsWith("https://") ? key : `/media/${key}`}
          alt={`${label} preview`}
          size="thumb"
        />
      ) : null}
      <label className="upload-zone">
        <Icon name="upload" />
        <strong>{label}</strong>
        <small>JPEG, PNG or WebP · Up to 5 MB</small>
        <InputControl
          id={id}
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
            validation?.clearField(id);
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
