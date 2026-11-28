"use client";
import {
  InputControl,
  TextAreaControl,
  ValidatedForm,
  type ValidationController,
} from "@/components/form-validation";
import { Select } from "@/components/select";

import { useCallback, useEffect, useReducer, useRef, useState } from "react";

import { useRouter } from "next/navigation";

import { api, ApiError } from "@/lib/api";

import { uploadImage } from "@/lib/upload";
import { clearReportDraft, type ReportDraft } from "@/lib/report-draft";
import { useReportDraft } from "@/features/issues/use-report-draft";
import { initialReportLocation, reportLocationReducer } from "@/lib/report-location";
import {
  requestReportSuggestion,
  suggestionChanges,
  type ReportSuggestion,
} from "@/lib/report-suggestion";
import { deviceLocation, resolveLocation } from "@/lib/location";

import { categories, categoryLabels, severities, validCoordinates } from "@urbankind/shared";

import { usePlatform } from "./provider";

import { PinPicker } from "./picker";

import { PlaceSearch } from "./place-search";

import { Icon } from "./icons";
import { CategoryIcon } from "./civic-icons";

import { IssueCard } from "./ui";

import type { Issue } from "@/lib/types";
import { reportSteps, reportStepError } from "@/lib/report-steps";
import { ReportHelp } from "./report-help";

function compress(file: File) {
  return new Promise<Blob>((resolve, reject) => {
    const url = URL.createObjectURL(file);

    const image = new Image();

    image.onload = () => {
      const scale = Math.min(1, 1600 / Math.max(image.width, image.height));

      const canvas = document.createElement("canvas");

      canvas.width = Math.max(1, Math.round(image.width * scale));

      canvas.height = Math.max(1, Math.round(image.height * scale));

      const context = canvas.getContext("2d");

      if (!context) {
        URL.revokeObjectURL(url);

        reject(new Error("Could not read that photo."));

        return;
      }

      context.drawImage(image, 0, 0, canvas.width, canvas.height);

      canvas.toBlob(
        (blob) => {
          URL.revokeObjectURL(url);

          if (!blob) reject(new Error("Could not read that photo."));
          else resolve(blob);
        },
        "image/jpeg",
        0.82,
      );
    };

    image.onerror = () => {
      URL.revokeObjectURL(url);

      reject(new Error("Could not read that photo."));
    };

    image.src = url;
  });
}

export function ReportForm() {
  const { city, user, location, refresh, loading: accountLoading } = usePlatform(),
    router = useRouter();

  const [reportLocation, dispatchLocation] = useReducer(
    reportLocationReducer,
    initialReportLocation(location?.lat ?? city.lat, location?.lng ?? city.lng),
  );
  const { lat, lng, address, neighbourhood } = reportLocation;
  const [title, setTitle] = useState(""),
    [summary, setSummary] = useState(""),
    [category, setCategory] = useState(""),
    [severity, setSeverity] = useState("medium");

  const [photo, setPhoto] = useState<Blob | null>(null),
    [preview, setPreview] = useState(""),
    [nearby, setNearby] = useState<Issue[]>([]),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false),
    [guess, setGuess] = useState(""),
    [ai, setAi] = useState(false);
  const [processingPhoto, setProcessingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState("");
  const [locationConfirmed, setLocationConfirmed] = useState(false);
  const [step, setStep] = useState(0);
  const formRef = useRef<HTMLFormElement>(null);
  const validation = useRef<ValidationController>(null);
  const [validationStep, setValidationStep] = useState<number | null>(null),
    [groupError, setGroupError] = useState(false);
  useEffect(() => {
    if (validationStep !== step || !message) return;
    const valid = validation.current?.validate() ?? true;
    setGroupError(valid);
    if (valid) {
      const heading = formRef.current?.querySelector<HTMLElement>(
        `[data-report-step="${step}"] h2`,
      );
      heading?.focus({ preventScroll: true });
      heading?.scrollIntoView({ block: "center" });
    }
  }, [validationStep, step, message]);
  useEffect(() => {
    formRef.current
      ?.querySelector<HTMLElement>(`[data-report-step="${step}"] h2`)
      ?.focus({ preventScroll: true });
  }, [step]);
  const [suggesting, setSuggesting] = useState(false);
  const suggestPending = useRef(false);
  const suggestionRequest = useRef<AbortController | null>(null);
  const suggestionVersion = useRef(0);
  const latestContent = useRef({ title, summary, category, severity });
  latestContent.current = { title, summary, category, severity };
  useEffect(
    () => () => {
      suggestionVersion.current++;
      suggestionRequest.current?.abort();
    },
    [],
  );
  const photoPending = useRef(false);
  const photoVersion = useRef(0);
  const photoInput = useRef<HTMLInputElement>(null);
  const submitting = useRef(false);
  const restore = useCallback((d: ReportDraft, blob: Blob | null) => {
    dispatchLocation({
      type: "restore",
      lat: d.lat,
      lng: d.lng,
      address: d.address,
      neighbourhood: d.neighbourhood,
    });
    setTitle(d.title);
    setSummary(d.summary);
    setCategory(d.category);
    setSeverity(d.severity);
    setPhoto(blob);
  }, []);
  const draft = useReportDraft(restore);
  const interactionsBlocked = useRef(true);
  interactionsBlocked.current = busy || !draft.ready;
  const snapshot = () => ({ lat, lng, title, summary, category, severity, neighbourhood, address });

  useEffect(() => {
    if (!draft.ready || draft.restored) return;
    try {
      const point = JSON.parse(localStorage.getItem("uk-location") ?? "null");
      if (point && validCoordinates(point.lat, point.lng)) {
        dispatchLocation({ type: "move", lat: point.lat, lng: point.lng });
      }
    } catch {}
  }, [draft.ready, draft.restored]);
  useEffect(() => {
    let alive = true;
    api<{ ai: boolean }>("/integrations")
      .then((c) => {
        if (alive) setAi(c.ai);
      })
      .catch(() => {});
    return () => {
      alive = false;
      photoVersion.current++;
    };
  }, []);

  useEffect(() => {
    if (!photo) {
      setPreview("");
      return;
    }
    const url = URL.createObjectURL(photo);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  useEffect(() => {
    if (!draft.ready || !validCoordinates(lat, lng)) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      api<{ issues: Issue[] }>(
        `/issues/nearby?lat=${lat}&lng=${lng}${category ? `&category=${category}` : ""}`,
        { signal: controller.signal },
      )
        .then((r) => setNearby(r.issues))
        .catch(() => {});
    }, 350);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [lat, lng, category, draft.ready]);

  const [area, setArea] = useState(""),
    [locating, setLocating] = useState(false);
  useEffect(() => {
    if (!draft.ready || !validCoordinates(lat, lng)) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      resolveLocation(lat, lng, controller.signal)
        .then((choice) => {
          if (controller.signal.aborted) return;
          setArea(choice.city.name);
          dispatchLocation({
            type: "resolved",
            lat,
            lng,
            address: choice.address,
            neighbourhood: choice.neighbourhood,
          });
        })
        .catch(() => {
          if (!controller.signal.aborted) setArea("Map location");
        });
    }, 600);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [lat, lng, draft.ready]);

  const move = useCallback((a: number, b: number) => {
    if (submitting.current || interactionsBlocked.current) return;
    dispatchLocation({ type: "move", lat: a, lng: b });
    setLocationConfirmed(false);
  }, []);

  const place = useCallback(
    (a: number, b: number, address: string) => {
      if (submitting.current || interactionsBlocked.current) return;
      dispatchLocation({ type: "move", lat: a, lng: b, address });
      setLocationConfirmed(false);
    },
    [move],
  );

  async function choose(file?: File) {
    if (!file) return;
    const version = ++photoVersion.current;
    photoPending.current = true;
    setProcessingPhoto(true);
    setPhotoError("");
    setMessage("");
    try {
      if (file.size > 20000000) throw new Error("Choose a photo smaller than 20 MB.");
      const processed = await compress(file);
      if (version === photoVersion.current) setPhoto(processed);
    } catch (e) {
      if (version === photoVersion.current) {
        const error = e instanceof Error ? e.message : "Could not read the photo.";
        setPhotoError(error);
        setMessage(error);
      }
    } finally {
      if (version === photoVersion.current) {
        photoPending.current = false;
        setProcessingPhoto(false);
      }
    }
  }

  async function locate() {
    setLocating(true);
    setMessage("");
    try {
      const p = await deviceLocation();
      move(p.coords.latitude, p.coords.longitude);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Choose a point on the map instead.");
    } finally {
      setLocating(false);
    }
  }

  async function suggest() {
    if (suggestPending.current || summary.trim().length < 20) return;
    const version = ++suggestionVersion.current;
    const controller = new AbortController();
    suggestionRequest.current = controller;
    const before = { title, summary, category, severity };
    suggestPending.current = true;
    setSuggesting(true);
    setGuess("Reading your description…");
    try {
      const r = await requestReportSuggestion(
        summary,
        (text, signal) =>
          api<ReportSuggestion>("/issues/suggest", {
            method: "POST",
            body: JSON.stringify({ text }),
            signal,
          }),
        controller.signal,
      );
      if (version !== suggestionVersion.current) return;
      const changes = suggestionChanges(before, latestContent.current, r);
      if (!changes) {
        setGuess("Your description changed. Request a new suggestion when you’re ready.");
        return;
      }
      if (changes.title !== undefined) setTitle(changes.title);
      if (changes.category !== undefined) setCategory(changes.category);
      if (changes.severity !== undefined) setSeverity(changes.severity);
      setGuess("Suggested from your description. Please check the category and severity.");
    } catch (e) {
      if (version === suggestionVersion.current)
        setGuess(e instanceof Error ? e.message : "Please try again.");
    } finally {
      if (version === suggestionVersion.current) {
        suggestPending.current = false;
        setSuggesting(false);
        suggestionRequest.current = null;
      }
    }
  }
  function cancelSuggestion() {
    if (!suggestPending.current) return;
    suggestionVersion.current++;
    suggestionRequest.current?.abort();
    suggestionRequest.current = null;
    suggestPending.current = false;
    setSuggesting(false);
    setGuess("Suggestion cancelled. Your details are unchanged.");
  }

  async function saveCopy(clear = false) {
    if (submitting.current || !draft.ready || (!clear && (photoPending.current || photoError)))
      return;
    cancelSuggestion();
    submitting.current = true;
    setBusy(true);
    setMessage("");
    try {
      if (clear) await draft.clear();
      else await draft.save(snapshot(), photo);
    } catch {
      setMessage(
        "This browser could not update your saved draft. Keep this page open; your current details are still here.",
      );
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting.current || accountLoading || !draft.ready) return;
    if (step < 2) {
      goToStep(step + 1);
      return;
    }
    setMessage("");
    if (photoPending.current || photoError) {
      setMessage(
        photoPending.current
          ? "Wait for your new photo to finish processing before sharing."
          : "Choose another photo or discard the failed replacement before sharing.",
      );
      return;
    }
    if (user && !photo) {
      setMessage("Add a photo so your community can see the issue.");
      return;
    }
    if (!validCoordinates(lat, lng)) {
      setMessage("Choose a valid location.");
      return;
    }
    if (user) {
      for (let index = 0; index < reportSteps.length; index++) {
        const error = stepError(index);
        if (error) {
          setStep(index);
          setValidationStep(index);
          setMessage(error);
          return;
        }
      }
    }
    cancelSuggestion();
    submitting.current = true;
    setBusy(true);
    try {
      if (!user) {
        await draft.save(snapshot(), photo);
        router.push("/signup?next=%2Freport");
        return;
      }
      const image = await uploadImage(photo!);
      const result = await api<{ issue: { slug: string } }>("/issues", {
        method: "POST",
        body: JSON.stringify({
          photo: image.key,
          lat,
          lng,
          title,
          summary,
          category,
          severity,
          neighbourhood,
          address,
        }),
      });
      // Storage cleanup must never turn a successful creation into a failed submission.
      void clearReportDraft().catch(() => {});
      router.push(`/issues/${result.issue.slug}`);
      router.refresh();
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        try {
          await draft.save(snapshot(), photo);
          await refresh();
          router.push("/login?next=%2Freport");
        } catch {
          setMessage(
            "Your session expired and this browser could not save the draft. Keep this page open and copy your report before signing in again.",
          );
        }
      } else setMessage(e instanceof Error ? e.message : "Could not submit your report.");
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  function stepError(index: number) {
    return reportStepError(index, {
      photo: !!photo,
      processingPhoto: photoPending.current,
      photoError,
      lat,
      lng,
      address,
      neighbourhood,
      locationConfirmed,
      title,
      summary,
      category,
      severity,
    });
  }
  function goToStep(next: number) {
    if (busy || !draft.ready) return;
    for (let index = 0; index < next; index++) {
      const error = stepError(index);
      if (error) {
        setStep(index);
        setValidationStep(index);
        setMessage(error);
        return;
      }
    }
    setMessage("");
    setStep(next);
  }
  async function saveAndSignIn() {
    if (submitting.current || !draft.ready || photoPending.current || photoError) return;
    submitting.current = true;
    setBusy(true);
    setMessage("");
    cancelSuggestion();
    try {
      await draft.save(snapshot(), photo);
      router.push("/signup?next=%2Freport");
    } catch {
      setMessage("Your draft could not be saved. Keep this page open and try again.");
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  return (
    <div className="report-layout">
      <ValidatedForm
        ref={formRef}
        validationRef={validation}
        onSubmit={submit}
        validateOnSubmit={false}
        onChange={() => {
          if (validationStep !== null) {
            setValidationStep(null);
            setGroupError(false);
            setMessage("");
          }
        }}
      >
        {validationStep === step && message ? (
          <p className="banner bad" role="alert">
            {message}
          </p>
        ) : null}
        <nav className="report-steps" aria-label="Report progress">
          {reportSteps.map((label, index) => (
            <button
              type="button"
              key={label}
              disabled={busy || !draft.ready}
              aria-current={step === index ? "step" : undefined}
              onClick={() => goToStep(index)}
            >
              <span>{index < step ? <Icon name="check" /> : index + 1}</span>
              <strong>{label}</strong>
            </button>
          ))}
        </nav>
        <div className="draft-notice" aria-live="polite">
          {!draft.ready ? <p>Restoring your saved draft…</p> : null}
          {draft.notice ? <p className="banner">{draft.notice}</p> : null}
        </div>
        <fieldset disabled={busy || !draft.ready} style={{ display: "contents" }}>
          <section
            className="form-section"
            data-report-step="0"
            data-validation-error={groupError && validationStep === 0}
            hidden={step !== 0}
            aria-labelledby="report-photo-heading"
          >
            <div className="form-section-head">
              <span>
                <Icon name="upload" />
              </span>
              <div>
                <div className="heading-title-row">
                  <h2 id="report-photo-heading" tabIndex={-1}>
                    Add a photo
                  </h2>
                  <ReportHelp step={0} />
                </div>
              </div>
            </div>
            {preview ? (
              <img src={preview} className="photo-preview" alt="Your report photo preview" />
            ) : null}
            <label className="upload-zone">
              <Icon name="upload" />
              <strong>{photo ? "Change photo" : "Choose a photo of the issue"}</strong>
              <small>Choose a JPEG, PNG or WebP photo. We’ll resize it for you.</small>
              <InputControl
                name="photo"
                required={!photo}
                ref={photoInput}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => void choose(e.target.files?.[0])}
                aria-label="Photo of the issue"
                disabled={busy || processingPhoto}
              />
            </label>
            {processingPhoto ? (
              <p className="fine" role="status">
                Processing your new photo… Your previous photo is kept until it is ready.
              </p>
            ) : null}
            {photoError ? (
              <div className="banner bad" role="alert">
                <p>{photoError}</p>
                <button
                  type="button"
                  className="text-link"
                  disabled={busy}
                  onClick={() => {
                    setPhotoError("");
                    setMessage("");
                    if (photoInput.current) photoInput.current.value = "";
                  }}
                >
                  Discard failed photo selection
                </button>
              </div>
            ) : null}
            {ai ? (
              <p className="fine">
                <Icon name="spark" /> Image analysis runs after submission. AI suggestions are
                always subject to your review.
              </p>
            ) : (
              <p className="fine">
                Avoid including identifiable faces, number plates or private information.
              </p>
            )}
          </section>

          <section
            className="form-section"
            data-report-step="1"
            data-validation-error={groupError && validationStep === 1}
            hidden={step !== 1}
            aria-labelledby="report-location-heading"
          >
            <div className="form-section-head">
              <span>
                <Icon name="pin" />
              </span>
              <div>
                <div className="heading-title-row">
                  <h2 id="report-location-heading" tabIndex={-1}>
                    Where is the issue?
                  </h2>
                  <ReportHelp step={1} />
                </div>
              </div>
            </div>
            <PlaceSearch onPick={place} />
            {step === 1 ? <PinPicker lat={lat} lng={lng} onPick={move} /> : null}
            <div className="progress-row">
              <span>
                {lat.toFixed(5)}, {lng.toFixed(5)}
              </span>
              <button type="button" disabled={locating} className="text-link" onClick={locate}>
                {locating ? "Locating…" : "Use my location"}
              </button>
            </div>
            <p className="location-caption">
              <Icon name="pin" />
              {area || "Finding this area…"} · Check the pin and address before sharing.
            </p>
            <div className="form-row">
              <label className="field">
                Neighbourhood
                <InputControl
                  name="neighbourhood"
                  required
                  maxLength={60}
                  minLength={2}
                  value={neighbourhood}
                  onChange={(e) => {
                    dispatchLocation({ type: "neighbourhood", value: e.target.value });
                  }}
                  placeholder="Neighbourhood name"
                />
              </label>
              <label className="field">
                Street or landmark
                <InputControl
                  name="address"
                  required
                  minLength={4}
                  maxLength={120}
                  value={address}
                  onChange={(e) => {
                    dispatchLocation({ type: "address", value: e.target.value });
                  }}
                  placeholder="Help someone find this spot"
                />
              </label>
            </div>
            <label className="check-field">
              <InputControl
                name="locationConfirmed"
                type="checkbox"
                required
                checked={locationConfirmed}
                onChange={(e) => setLocationConfirmed(e.target.checked)}
              />
              I’ve checked that the map pin shows the issue’s location.
            </label>
            <details>
              <summary className="fine">Adjust coordinates manually</summary>
              <div className="form-row">
                <label className="field">
                  Latitude
                  <InputControl
                    type="number"
                    step="any"
                    min={-90}
                    max={90}
                    value={lat}
                    onChange={(e) => {
                      move(Number(e.target.value), lng);
                    }}
                  />
                </label>
                <label className="field">
                  Longitude
                  <InputControl
                    type="number"
                    step="any"
                    min={-180}
                    max={180}
                    value={lng}
                    onChange={(e) => {
                      move(lat, Number(e.target.value));
                    }}
                  />
                </label>
              </div>
            </details>
          </section>

          <section
            className="form-section"
            data-report-step="2"
            data-validation-error={groupError && validationStep === 2}
            hidden={step !== 2}
            aria-labelledby="report-details-heading"
          >
            <div className="form-section-head">
              <span>
                <Icon name="community" />
              </span>
              <div>
                <div className="heading-title-row">
                  <h2 id="report-details-heading" tabIndex={-1}>
                    Describe the issue
                  </h2>
                  <ReportHelp step={2} />
                </div>
              </div>
            </div>
            <label className="field">
              What’s happening?
              <TextAreaControl
                name="summary"
                minLength={20}
                maxLength={600}
                required
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="What did you notice? How does it affect the people around you?"
              />
            </label>
            <div className="suggestion-actions">
              <button
                className="btn-quiet btn-small"
                type="button"
                disabled={suggesting || summary.trim().length < 20}
                onClick={suggest}
              >
                {suggesting ? "Reading your description…" : "Suggest details from description"}
              </button>
              {suggesting ? (
                <button type="button" className="text-link" onClick={cancelSuggestion}>
                  Cancel suggestion
                </button>
              ) : null}
              {guess ? (
                <p className="fine" role="status">
                  {guess}
                </p>
              ) : null}
            </div>
            <label className="field">
              Give your report a title
              <InputControl
                name="title"
                required
                minLength={8}
                maxLength={90}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="For example, litter collecting by the park entrance"
              />
            </label>
            <div className="form-row">
              <label className="field">
                Category
                <Select
                  aria-label="Category"
                  name="category"
                  required
                  value={category}
                  onValueChange={setCategory}
                  renderOption={(value, label) =>
                    value ? (
                      <span className="category-label">
                        <CategoryIcon category={value} />
                        {label}
                      </span>
                    ) : (
                      label
                    )
                  }
                >
                  <option value="">Choose a category</option>
                  {categories.map((c) => (
                    <option key={c} value={c}>
                      {categoryLabels[c]}
                    </option>
                  ))}
                </Select>
              </label>
              <label className="field">
                Severity
                <Select
                  aria-label="Severity"
                  name="severity"
                  value={severity}
                  onValueChange={setSeverity}
                >
                  {severities.map((s) => (
                    <option key={s} value={s}>
                      {s[0].toUpperCase() + s.slice(1)}
                    </option>
                  ))}
                </Select>
              </label>
            </div>
          </section>

          {nearby.length && step === 1 ? (
            <section className="form-section">
              <h2>Someone nearby noticed, too.</h2>
              <p className="muted">
                If one of these is the same issue, confirm their report to bring your voices
                together.
              </p>
              {nearby.map((i) => (
                <IssueCard key={i.slug} issue={i} />
              ))}
            </section>
          ) : null}

          <div className="panel report-form-actions">
            {step === 2 ? (
              <div className="report-review-summary">
                {preview ? <img src={preview} alt="Selected report photo" /> : null}
                <div>
                  <strong>
                    {categoryLabels[category as keyof typeof categoryLabels] ?? "Your report"}
                  </strong>
                  <p>
                    {address}
                    {neighbourhood ? `, ${neighbourhood}` : ""}
                  </p>
                </div>
                <button type="button" className="text-link" onClick={() => goToStep(1)}>
                  Edit location
                </button>
              </div>
            ) : null}
            {step === 2 ? (
              <p className="fine">
                Your report and photo become public after publication checks or admin approval. This
                is a community report, not an official municipal complaint.
              </p>
            ) : null}
            {message ? (
              <p className="banner bad" role="alert">
                {message}
              </p>
            ) : null}
            <div className="report-step-actions">
              {step > 0 ? (
                <button type="button" className="btn-quiet" onClick={() => goToStep(step - 1)}>
                  Back
                </button>
              ) : null}
              {step < 2 ? (
                <button
                  key="report-next-step"
                  type="button"
                  className="btn"
                  disabled={processingPhoto || !!photoError}
                  onClick={(event) => {
                    event.preventDefault();
                    goToStep(step + 1);
                  }}
                >
                  {step === 0 ? "Continue to location" : "Continue to details"}
                  <Icon name="chevron" />
                </button>
              ) : (
                <button
                  key="report-submit"
                  type="submit"
                  className="btn full"
                  disabled={
                    busy || !draft.ready || accountLoading || processingPhoto || !!photoError
                  }
                >
                  {accountLoading
                    ? "Checking your account…"
                    : processingPhoto
                      ? "Processing your photo…"
                      : busy
                        ? "Saving or sharing your report…"
                        : user
                          ? "Submit report"
                          : "Save draft & create an account"}
                </button>
              )}
            </div>
            <div className="draft-actions">
              <button
                type="button"
                className="btn-quiet"
                disabled={processingPhoto || !!photoError}
                onClick={() => void saveCopy()}
              >
                Save draft
              </button>
              {draft.exists ? (
                <button type="button" className="text-link" onClick={() => void saveCopy(true)}>
                  Clear saved copy
                </button>
              ) : null}
              {!user && !accountLoading ? (
                <button
                  type="button"
                  className="text-link"
                  disabled={processingPhoto || !!photoError}
                  onClick={() => void saveAndSignIn()}
                >
                  Save & create account
                </button>
              ) : null}
            </div>
            <details className="draft-help">
              <summary>About saved drafts</summary>
              <p className="fine">
                You can save an unfinished report and return to this tab after signing in. Closing
                the tab may discard its saved draft. Drafts expire after 7 days and are not
                published.
              </p>
            </details>
            {draft.error ? (
              <p className="banner bad" role="alert">
                {draft.error}
              </p>
            ) : null}
          </div>
        </fieldset>
      </ValidatedForm>
    </div>
  );
}
