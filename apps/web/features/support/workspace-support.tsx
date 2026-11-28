"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { SupportWorkspace } from "@urbankind/shared";
import { ActionForm, TextArea } from "@/components/forms";
import { InputControl } from "@/components/form-validation";
import { usePlatform } from "@/components/provider";
import { rupee } from "@/lib/format";
import { workspaceHref } from "@/lib/workspace-navigation";
import { SupportError, useSupportData } from "./support-data";
import { DonationOrderList } from "./order-list";
import { supportSettingsSnapshot, type SupportSettingsSnapshot } from "./support-model";

export function WorkspaceSupport({
  slug,
  active = true,
}: {
  slug: string;
  role?: string;
  active?: boolean;
}) {
  const { user } = usePlatform(),
    [cursors, setCursors] = useState<(string | null)[]>([null]),
    [notice, setNotice] = useState(""),
    [conflicted, setConflicted] = useState(false),
    [snapshot, setSnapshot] = useState<{ scope: string; data: SupportWorkspace } | null>(null),
    [pinned, setPinned] = useState<SupportSettingsSnapshot | null>(null),
    [reloadingSettings, setReloadingSettings] = useState(false),
    [settingsReset, setSettingsReset] = useState(0);
  const scope = `${user?.id ?? ""}:${slug}`,
    currentScope = useRef(scope);
  currentScope.current = scope;
  const cursor = cursors.at(-1),
    focus = useRef<HTMLDivElement>(null),
    focusPage = useRef(false),
    reloadSettingsWanted = useRef(false);
  const {
    data: pageData,
    error,
    needsSignIn,
    accessDenied,
    loading,
    reload,
    clear,
  } = useSupportData<SupportWorkspace>(
    `/workspace/${slug}/support?limit=25${cursor ? `&before=${encodeURIComponent(cursor)}` : ""}`,
    active,
  );
  // A reporting page failure must not unmount the settings form and its unsaved fields.
  const data = accessDenied
    ? null
    : (pageData ?? (snapshot?.scope === scope ? snapshot.data : null));
  useEffect(() => {
    if (pageData && !accessDenied) {
      const replace = reloadSettingsWanted.current;
      setSnapshot({ scope, data: pageData });
      setPinned((previous) => supportSettingsSnapshot(previous, scope, pageData.settings, replace));
      if (reloadSettingsWanted.current) {
        setSettingsReset((v) => v + 1);
        reloadSettingsWanted.current = false;
        setReloadingSettings(false);
        setConflicted(false);
      }
    }
  }, [pageData, scope, accessDenied]);
  useEffect(() => {
    if (accessDenied) {
      setSnapshot(null);
      setPinned(null);
    }
  }, [accessDenied]);
  useEffect(() => {
    setSnapshot(null);
    setPinned(null);
    setCursors([null]);
    setNotice("");
    setConflicted(false);
    setReloadingSettings(false);
    reloadSettingsWanted.current = false;
    focusPage.current = false;
  }, [user?.id, slug]);
  useEffect(() => {
    if (pageData && focusPage.current) {
      focus.current?.focus();
      focusPage.current = false;
    }
  }, [pageData]);
  const refresh = () => {
    reload();
  };
  const reloadSettings = () => {
    reloadSettingsWanted.current = true;
    setReloadingSettings(true);
    reload();
  };
  if (!data)
    return (
      <>
        <SupportError error={error} needsSignIn={needsSignIn} onRetry={refresh} />
        {error && cursors.length > 1 ? (
          <button
            className="btn-quiet"
            type="button"
            onClick={() => {
              focusPage.current = true;
              setCursors([null]);
            }}
          >
            Back to first page
          </button>
        ) : null}
        {loading && !error ? (
          <div className="skeleton" aria-label="Loading organisation support" />
        ) : null}
      </>
    );
  const settings = pinned?.scope === scope ? pinned.settings : data.settings;
  const newerSettings = settings.revision !== data.settings.revision;
  return (
    <div className="form-stack support-workspace">
      <div className="section-head">
        <div>
          <h2>Organisation support</h2>
          <p className="fine">Test checkout is active. No money is collected or transferred.</p>
        </div>
        <Link className="btn-quiet btn-small" href={`/support/organisation/${slug}`}>
          View support page
        </Link>
      </div>
      {notice ? (
        <p className="banner" role="status">
          {notice}
        </p>
      ) : null}
      <dl className="support-workspace-totals">
        <div>
          <dt>Completed test support</dt>
          <dd>{rupee(data.totals.mockAmount)}</dd>
        </div>
        <div>
          <dt>Completed checkouts</dt>
          <dd>{data.totals.mockCount}</dd>
        </div>
        <div>
          <dt>Real funds collected</dt>
          <dd>{rupee(data.totals.realAmount)}</dd>
        </div>
      </dl>
      {data.canManageSettings ? (
        <ActionForm
          key={`${scope}:${settings.revision}:${settingsReset}`}
          title="Support settings"
          description="Enable direct support for your organisation and its events. Campaigns can have their own budgeted support pages."
          path={`/organisations/${slug}/support-settings`}
          button="Save support settings"
          disabled={conflicted || newerSettings || reloadingSettings}
          onConflict={() => {
            if (currentScope.current === scope) setConflicted(true);
          }}
          onAccessDenied={() => {
            if (currentScope.current !== scope) return;
            clear();
            setSnapshot(null);
            setPinned(null);
            setNotice("");
            setConflicted(false);
            setReloadingSettings(false);
            reloadSettingsWanted.current = false;
            reload();
          }}
          onSaved={() => {
            if (currentScope.current !== scope) return;
            setNotice("Support settings updated.");
            reloadSettings();
          }}
          encode={(form) => ({
            enabled: form.get("enabled") === "on",
            message: String(form.get("message") ?? ""),
            expectedRevision: settings.revision,
          })}
        >
          <label className="check-row support-enabled">
            <InputControl
              type="checkbox"
              name="enabled"
              defaultChecked={settings.enabled}
              disabled={!data.verified && !settings.enabled}
            />
            <span>
              <strong>Accept organisation and event support</strong>
              <small>
                {settings.enabled
                  ? "Support is enabled in test mode."
                  : "Support is currently switched off."}
              </small>
            </span>
          </label>
          {!data.verified ? (
            <p className="fine">
              Complete organisation verification before enabling support.{" "}
              <Link className="text-link" href={workspaceHref(slug, "Verification")}>
                Open verification
              </Link>
            </p>
          ) : null}
          <TextArea
            name="message"
            label="A short message for supporters (optional)"
            defaultValue={settings.message}
            required={false}
            minLength={0}
            maxLength={1000}
          />
        </ActionForm>
      ) : (
        <div className="panel">
          <h2>Support is {data.settings.enabled ? "enabled" : "switched off"}</h2>
          <p className="fine">Only the organisation owner can change support settings.</p>
        </div>
      )}
      {conflicted || newerSettings ? (
        <div className="banner bad" role="alert">
          <p>
            Support settings changed elsewhere. Your edits are kept here. Reload the latest settings
            before saving.
          </p>
          <button
            type="button"
            className="text-link"
            disabled={reloadingSettings && !error}
            onClick={reloadSettings}
          >
            {reloadingSettings && !error ? "Reloading…" : "Reload settings"}
          </button>
        </div>
      ) : null}
      <section className="panel form-stack">
        <h2>Support activity</h2>
        <SupportError error={error} needsSignIn={needsSignIn} onRetry={refresh} />
        {loading ? (
          <p className="fine" role="status">
            Loading support activity…
          </p>
        ) : null}
        <div
          ref={focus}
          tabIndex={-1}
          role="region"
          aria-label="Organisation support activity page"
        >
          {!pageData ? null : pageData.orders.items.length ? (
            <DonationOrderList orders={pageData.orders.items} organisation />
          ) : (
            <p className="muted">
              {cursors.length > 1
                ? "No records on this page. Return to the previous page."
                : "Support checkout activity will appear here."}
            </p>
          )}
          {pageData ? (
            <p className="fine" role="status">
              {pageData.orders.items.length} on this page · {pageData.orders.total} total
            </p>
          ) : null}
        </div>
        <div className="actions" role="group" aria-label="Organisation support activity pages">
          {cursors.length > 1 ? (
            <button
              type="button"
              className="btn-quiet"
              disabled={loading}
              onClick={() => {
                focusPage.current = true;
                setCursors((v) => v.slice(0, -1));
              }}
            >
              Previous
            </button>
          ) : null}
          {data.orders.nextCursor ? (
            <button
              type="button"
              className="btn-quiet"
              disabled={loading || !!error}
              onClick={() => {
                focusPage.current = true;
                setCursors((v) => [...v, data.orders.nextCursor]);
              }}
            >
              Next
            </button>
          ) : null}
        </div>
      </section>
    </div>
  );
}
