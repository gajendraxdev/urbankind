"use client";
import { ValidatedForm, InputControl } from "@/components/form-validation";
import { Select } from "@/components/select";
import { api } from "@/lib/api";
import type { IntegrationSettings } from "@urbankind/shared";
import { useEffect, useState } from "react";
import { Icon } from "@/components/icons";
import { ContextHelp } from "@/components/context-help";
import type { ValidationController } from "@/components/form-validation";

type State = {
  settings: IntegrationSettings;
  revision: number;
  models: string[];
  credentials: {
    openai: boolean;
    smtp: boolean;
    resend: boolean;
    r2: boolean;
    storageProvider: string;
    emailFrom: string;
  };
  available: { ai: boolean; email: boolean };
};
export function IntegrationPanel() {
  const [data, setData] = useState<State | null>(null),
    [error, setError] = useState(""),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  async function load() {
    try {
      setData(await api<State>("/admin/integrations"));
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load integration settings.");
    }
  }
  useEffect(() => {
    void load();
  }, []);
  async function save(e: React.FormEvent<HTMLFormElement>, validation: ValidationController) {
    e.preventDefault();
    if (!data) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await api("/admin/integrations", {
        method: "PUT",
        body: JSON.stringify({ settings: data.settings, revision: data.revision }),
      });
      await load();
      setMessage(
        "Integration settings saved. The API and worker use these settings on their next request or job.",
      );
    } catch (e) {
      validation.showServerErrors(e);
      setError(e instanceof Error ? e.message : "Could not save settings.");
    } finally {
      setBusy(false);
    }
  }
  if (!data)
    return (
      <div className="panel">
        {error ? (
          <p role="alert" className="banner bad">
            {error}
          </p>
        ) : (
          <div className="skeleton" />
        )}
        <button type="button" className="text-link" onClick={load}>
          Reload settings
        </button>
      </div>
    );
  const s = data.settings;
  const change = (settings: IntegrationSettings) => setData({ ...data, settings });
  return (
    <ValidatedForm className="form-stack integration-panel" onSubmit={save}>
      <div className="integration-intro">
        <span className="feature-icon">
          <Icon name="settings" />
        </span>
        <div>
          <div className="heading-title-row">
            <h2>Integration settings</h2>
            <ContextHelp label="About integration settings">
              <p>
                Manage behaviour here. API keys, SMTP credentials and bucket credentials stay in
                server environment variables.
              </p>
            </ContextHelp>
          </div>
        </div>
      </div>
      <fieldset disabled={busy} className="integration-fields">
        <section className="panel form-stack">
          <div className="integration-heading">
            <span className="feature-icon">
              <Icon name="spark" />
            </span>
            <div>
              <h2>OpenAI photo analysis</h2>
              <p className="fine">
                Visual suggestions for human review, powered by the OpenAI API.
              </p>
            </div>
            <span className="pill">
              {data.credentials.openai ? "API key configured" : "API key needed"}
            </span>
          </div>
          <label className="check-field">
            <InputControl
              type="checkbox"
              checked={s.ai.enabled}
              onChange={(e) => change({ ...s, ai: { ...s.ai, enabled: e.target.checked } })}
            />
            Enable analysis and allow the worker to process queued photos
          </label>
          <div className="form-row">
            <label className="field">
              OpenAI model
              <Select
                aria-label="OpenAI model"
                name="model"
                value={s.ai.model}
                onValueChange={(model) => change({ ...s, ai: { ...s.ai, model } })}
              >
                {data.models.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </Select>
              <small>Models approved in OPENAI_ALLOWED_MODELS.</small>
            </label>
            <label className="field">
              Image detail
              <Select
                aria-label="Image detail"
                name="detail"
                value={s.ai.detail}
                onValueChange={(detail) =>
                  change({
                    ...s,
                    ai: { ...s.ai, detail: detail as IntegrationSettings["ai"]["detail"] },
                  })
                }
              >
                <option value="auto">Automatic</option>
                <option value="low">Low</option>
                <option value="high">High</option>
              </Select>
            </label>
          </div>
          <label className="field">
            Maximum output tokens
            <InputControl
              errorName="settings.ai.maxOutputTokens"
              type="number"
              min={400}
              max={3000}
              required
              value={s.ai.maxOutputTokens}
              onChange={(e) =>
                change({ ...s, ai: { ...s.ai, maxOutputTokens: Number(e.target.value) } })
              }
            />
            <small>
              Limits the output per attempt. Workers retry failed analysis up to three times.
            </small>
          </label>
          {!data.credentials.openai ? (
            <p className="banner">
              Add OPENAI_API_KEY to the API and worker environment to activate this service.
              Enabling this switch alone does not configure credentials.
            </p>
          ) : null}
        </section>
        <section className="panel form-stack">
          <div className="integration-heading">
            <span className="feature-icon">
              <Icon name="bell" />
            </span>
            <div>
              <h2>Account emails</h2>
              <p className="fine">
                Deliver one-time sign-in codes through your chosen email provider.
              </p>
            </div>
          </div>
          <label className="field">
            Email transport
            <Select
              aria-label="Email transport"
              name="provider"
              value={s.email.provider}
              onValueChange={(provider) =>
                change({
                  ...s,
                  email: { provider: provider as IntegrationSettings["email"]["provider"] },
                })
              }
            >
              <option value="smtp">SMTP · Nodemailer</option>
              <option value="resend">Resend API</option>
              <option value="disabled">Disabled</option>
            </Select>
          </label>
          <div className="pills">
            <span className="pill">
              SMTP: {data.credentials.smtp ? "Configured" : "Credentials needed"}
            </span>
            <span className="pill">
              Resend: {data.credentials.resend ? "Configured" : "Credentials needed"}
            </span>
          </div>
          <p className="fine">
            Sender: {data.credentials.emailFrom || "Set EMAIL_FROM on the server"}. Nodemailer is
            the mail transport; your SMTP provider handles delivery. Failed delivery never silently
            falls back to a development code.
          </p>
        </section>
        <section className="panel form-stack">
          <div className="integration-heading">
            <span className="feature-icon">
              <Icon name="upload" />
            </span>
            <div>
              <h2>Private R2 image storage</h2>
              <p className="fine">
                Direct uploads, server validation and short-lived signed downloads.
              </p>
            </div>
            <span className="pill">{data.credentials.storageProvider}</span>
          </div>
          <label className="check-field">
            <InputControl
              type="checkbox"
              checked={s.storage.directUploads}
              onChange={(e) =>
                change({ ...s, storage: { ...s.storage, directUploads: e.target.checked } })
              }
            />
            Allow direct browser uploads to the private staging area
          </label>
          <div className="form-row">
            <label className="field">
              Upload link lifetime (seconds)
              <InputControl
                errorName="settings.storage.uploadUrlSeconds"
                required
                type="number"
                min={60}
                max={300}
                value={s.storage.uploadUrlSeconds}
                onChange={(e) =>
                  change({
                    ...s,
                    storage: { ...s.storage, uploadUrlSeconds: Number(e.target.value) },
                  })
                }
              />
            </label>
            <label className="field">
              Download link lifetime (seconds)
              <InputControl
                errorName="settings.storage.downloadUrlSeconds"
                required
                type="number"
                min={60}
                max={900}
                value={s.storage.downloadUrlSeconds}
                onChange={(e) =>
                  change({
                    ...s,
                    storage: { ...s.storage, downloadUrlSeconds: Number(e.target.value) },
                  })
                }
              />
            </label>
          </div>
          <p className="fine">
            {data.credentials.r2
              ? "R2 credentials configured."
              : "Add R2 credentials and STORAGE_PROVIDER=r2 on the server."}{" "}
            Final keys become usable after the server checks the image. Published civic photos are
            public evidence; private bucket access does not make published reports confidential.
          </p>
        </section>
      </fieldset>
      {error ? (
        <p role="alert" className="banner bad">
          {error}{" "}
          <button type="button" className="text-link" onClick={load}>
            Reload settings
          </button>
        </p>
      ) : null}
      {message ? (
        <p role="status" className="banner">
          {message}
        </p>
      ) : null}
      <button className="btn" disabled={busy}>
        {busy ? "Saving…" : "Save integration settings"}
      </button>
      <p className="fine">
        Changes are restricted to administrators, version checked and recorded in the audit log.
        Storage endpoints and credentials require deployment configuration.
      </p>
    </ValidatedForm>
  );
}
