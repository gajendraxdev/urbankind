"use client";
import { Select } from "@/components/select";

import { useCallback, useEffect, useRef, useState } from "react";

import { useRouter } from "next/navigation";

import { api, ApiError } from "@/lib/api";

import { uploadImage } from "@/lib/upload";
import { draftPhoto } from "@/lib/draft-store";
import { saveReportDraft } from "@/lib/report-draft";
import { deviceLocation, resolveLocation } from "@/lib/location";

import { categories, categoryLabels, severities, validCoordinates } from "@urbankind/shared";

import { usePlatform } from "./provider";

import { PinPicker } from "./picker";

import { PlaceSearch } from "./place-search";

import { Icon } from "./icons";
import { CategoryIcon } from "./civic-icons";

import { IssueCard } from "./ui";

import type { Issue } from "@/lib/types";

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
  const { city, user, location, refresh } = usePlatform(),
    router = useRouter();

  const [lat, setLat] = useState(location?.lat ?? city.lat),
    [lng, setLng] = useState(location?.lng ?? city.lng),
    [title, setTitle] = useState(""),
    [summary, setSummary] = useState(""),
    [category, setCategory] = useState(""),
    [severity, setSeverity] = useState("medium"),
    [neighbourhood, setNeighbourhood] = useState(""),
    [address, setAddress] = useState("");

  const [photo, setPhoto] = useState<Blob | null>(null),
    [preview, setPreview] = useState(""),
    [nearby, setNearby] = useState<Issue[]>([]),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false),
    [guess, setGuess] = useState(""),
    [ai, setAi] = useState(false);
  const [processingPhoto, setProcessingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState("");
  const photoPending = useRef(false);
  const photoVersion = useRef(0);
  const photoInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let alive = true;
    const startingPhotoVersion = photoVersion.current;
    const saved = sessionStorage.getItem("uk-report-draft");
    if (saved) {
      try {
        const d = JSON.parse(saved);
        setLat(d.lat);
        setLng(d.lng);
        setTitle(d.title);
        setSummary(d.summary);
        setCategory(d.category);
        setSeverity(d.severity);
        setNeighbourhood(d.neighbourhood);
        setAddress(d.address);
      } catch {}
    }
    if (!saved) {
      try {
        const point = JSON.parse(localStorage.getItem("uk-location") ?? "null");
        if (point && validCoordinates(point.lat, point.lng)) {
          setLat(point.lat);
          setLng(point.lng);
        }
      } catch {}
    }
    draftPhoto("report")
      .then((blob) => {
        if (alive && blob && photoVersion.current === startingPhotoVersion) setPhoto(blob);
      })
      .catch(() => {});
    api<{ ai: boolean }>("/integrations")
      .then((c) => setAi(c.ai))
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
    if (!validCoordinates(lat, lng)) return;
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
  }, [lat, lng, category]);

  const [area, setArea] = useState(""),
    [locating, setLocating] = useState(false);
  useEffect(() => {
    if (!validCoordinates(lat, lng)) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      resolveLocation(lat, lng, controller.signal)
        .then((choice) => {
          setArea(choice.city.name);
          if (choice.address) setAddress(choice.address.slice(0, 120));
          if (choice.neighbourhood) setNeighbourhood(choice.neighbourhood.slice(0, 60));
        })
        .catch(() => {
          if (!controller.signal.aborted) setArea("Map location");
        });
    }, 600);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [lat, lng]);

  const move = useCallback((a: number, b: number) => {
    setLat(Math.round(a * 1e6) / 1e6);
    setLng(Math.round(b * 1e6) / 1e6);
  }, []);

  const place = useCallback(
    (a: number, b: number, address: string) => {
      move(a, b);
      setAddress(address);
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
    setGuess("Reading your description…");
    try {
      const r = await api<{ title: string; category: string; severity: string }>(
        "/issues/suggest",
        { method: "POST", body: JSON.stringify({ text: summary }) },
      );
      if (!title) setTitle(r.title);
      setCategory(r.category);
      setSeverity(r.severity);
      setGuess("Suggested from your description. Please check the category and severity.");
    } catch (e) {
      setGuess(e instanceof Error ? e.message : "Please try again.");
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setMessage("");
    if (photoPending.current || photoError) {
      setMessage(
        photoPending.current
          ? "Wait for your new photo to finish processing before sharing."
          : "Choose another photo or discard the failed replacement before sharing.",
      );
      return;
    }
    if (!photo) {
      setMessage("Add a photo so your community can see the issue.");
      return;
    }
    if (!validCoordinates(lat, lng)) {
      setMessage("Choose a valid location.");
      return;
    }
    setBusy(true);
    try {
      if (!user) {
        await saveReportDraft(
          { lat, lng, title, summary, category, severity, neighbourhood, address },
          photo,
        );
        router.push("/signup?next=%2Freport");
        return;
      }
      const image = await uploadImage(photo);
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
      sessionStorage.removeItem("uk-report-draft");
      await draftPhoto("report", null).catch(() => {});
      router.push(`/issues/${result.issue.slug}`);
      router.refresh();
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        try {
          await saveReportDraft(
            { lat, lng, title, summary, category, severity, neighbourhood, address },
            photo,
          );
          await refresh();
          router.push("/login?next=%2Freport");
        } catch {
          setMessage(
            "Your session expired and this browser could not save the draft. Keep this page open and copy your report before signing in again.",
          );
        }
      } else setMessage(e instanceof Error ? e.message : "Could not submit your report.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="report-layout">
      <form onSubmit={submit}>
        <section className="form-section">
          <div className="form-section-head">
            <span>
              <Icon name="upload" />
            </span>
            <div>
              <h2>Show us what you see.</h2>
              <p>A clear photo makes a good starting point.</p>
            </div>
          </div>
          {preview ? (
            <img src={preview} className="photo-preview" alt="Your report photo preview" />
          ) : null}
          <label className="upload-zone">
            <Icon name="upload" />
            <strong>{photo ? "Change your photo" : "Drop a little light on the problem."}</strong>
            <small>Choose a JPEG, PNG or WebP photo. We’ll resize it for you.</small>
            <input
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
              <Icon name="spark" /> Image analysis runs after submission. AI suggestions are always
              subject to your review.
            </p>
          ) : (
            <p className="fine">
              Avoid including identifiable faces, number plates or private information.
            </p>
          )}
        </section>

        <section className="form-section">
          <div className="form-section-head">
            <span>
              <Icon name="pin" />
            </span>
            <div>
              <h2>Put it on the map.</h2>
              <p>Choose the exact spot, anywhere. We’ll organise the report by its location.</p>
            </div>
          </div>
          <PlaceSearch onPick={place} />
          <PinPicker lat={lat} lng={lng} onPick={move} />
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
              <input
                required
                maxLength={60}
                minLength={2}
                value={neighbourhood}
                onChange={(e) => setNeighbourhood(e.target.value)}
                placeholder="Neighbourhood name"
              />
            </label>
            <label className="field">
              Street or landmark
              <input
                required
                minLength={4}
                maxLength={120}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Help someone find this spot"
              />
            </label>
          </div>
          <label className="check-field">
            <input type="checkbox" required />
            I’ve checked that the map pin shows the issue’s location.
          </label>
          <details>
            <summary className="fine">Adjust coordinates manually</summary>
            <div className="form-row">
              <label className="field">
                Latitude
                <input
                  type="number"
                  step="any"
                  min={-90}
                  max={90}
                  value={lat}
                  onChange={(e) => setLat(Number(e.target.value))}
                />
              </label>
              <label className="field">
                Longitude
                <input
                  type="number"
                  step="any"
                  min={-180}
                  max={180}
                  value={lng}
                  onChange={(e) => setLng(Number(e.target.value))}
                />
              </label>
            </div>
          </details>
        </section>

        <section className="form-section">
          <div className="form-section-head">
            <span>
              <Icon name="community" />
            </span>
            <div>
              <h2>Tell the story.</h2>
              <p>A little context helps your neighbours understand.</p>
            </div>
          </div>
          <label className="field">
            What’s happening?
            <textarea
              minLength={20}
              maxLength={600}
              required
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="What did you notice? How does it affect the people around you?"
            />
          </label>
          <div>
            <button className="btn-quiet btn-small" type="button" onClick={suggest}>
              Suggest details from description
            </button>
            {guess ? (
              <p className="fine" role="status">
                {guess}
              </p>
            ) : null}
          </div>
          <label className="field">
            Give your report a title
            <input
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
              <Select aria-label="Severity" value={severity} onValueChange={setSeverity}>
                {severities.map((s) => (
                  <option key={s} value={s}>
                    {s[0].toUpperCase() + s.slice(1)}
                  </option>
                ))}
              </Select>
            </label>
          </div>
        </section>

        {nearby.length ? (
          <section className="form-section">
            <h2>Someone nearby noticed, too.</h2>
            <p className="muted">
              If one of these is the same issue, confirm their report to bring your voices together.
            </p>
            {nearby.map((i) => (
              <IssueCard key={i.slug} issue={i} />
            ))}
          </section>
        ) : null}

        <div className="panel">
          <p className="fine">
            Your report and photo become public after publication checks or admin approval. This is
            a community report, not an official municipal complaint.
          </p>
          {message ? (
            <p className="banner bad" role="alert">
              {message}
            </p>
          ) : null}
          <button
            className="btn full"
            disabled={busy || processingPhoto || !!photoError}
            style={{ marginTop: 20 }}
          >
            {processingPhoto
              ? "Processing your photo…"
              : busy
                ? "Sharing your report…"
                : user
                  ? "Share with your community"
                  : "Save draft & create an account"}
          </button>
        </div>
      </form>
      <aside className="report-sidebar">
        <div className="panel">
          <span className="feature-icon">
            <Icon name="heart" />
          </span>
          <h3>A good report goes a long way.</h3>
          <p>
            Keep it clear, kind and specific. You’re helping people understand a place they share.
          </p>
          <ul className="check-list">
            <li>
              <Icon name="check" />
              One issue per report
            </li>
            <li>
              <Icon name="check" />A clear, recent photograph
            </li>
            <li>
              <Icon name="check" />
              The right location
            </li>
            <li>
              <Icon name="check" />
              No personal information
            </li>
          </ul>
          <p>
            Electrical faults, road repairs and hazardous work need qualified authorities. Never put
            yourself at risk to take a photo.
          </p>
        </div>
      </aside>
    </div>
  );
}
