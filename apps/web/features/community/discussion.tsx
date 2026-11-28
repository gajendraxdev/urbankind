"use client";
import { ValidatedForm, TextAreaControl } from "@/components/form-validation";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { DiscussionComment, DiscussionKind, DiscussionPage } from "@urbankind/shared";
import { api, ApiError } from "@/lib/api";
import { CommentAuthor } from "./comment-author";
import { usePlatform } from "@/components/provider";
import { Select } from "@/components/select";
import { ActionForm, TextArea } from "@/components/forms";
import { Icon } from "@/components/icons";
import { ReportContent } from "./report-content";
import { ContextHelp } from "@/components/context-help";

function CommentComposer({
  label,
  button = "Post comment",
  initial = "",
  busy,
  onSave,
  onCancel,
}: {
  label: string;
  button?: string;
  initial?: string;
  busy: boolean;
  onSave: (body: string) => Promise<boolean>;
  onCancel?: () => void;
}) {
  const [body, setBody] = useState(initial);
  return (
    <ValidatedForm
      className="comment-composer"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!busy && (await onSave(body))) setBody("");
      }}
    >
      <label className="field">
        {label}
        <TextAreaControl
          name="body"
          required
          minLength={2}
          maxLength={2000}
          rows={3}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          disabled={busy}
        />
      </label>
      <p className="fine">Public comment · Keep personal details private.</p>
      <div className="actions">
        <button className="btn btn-small" disabled={busy || body.trim().length < 2}>
          {busy ? "Saving…" : button}
        </button>
        {onCancel ? (
          <button className="text-link" type="button" disabled={busy} onClick={onCancel}>
            Cancel
          </button>
        ) : null}
      </div>
    </ValidatedForm>
  );
}

export function Discussion({ kind, targetRef }: { kind: DiscussionKind; targetRef: string }) {
  const { user } = usePlatform(),
    path = usePathname(),
    base = `/discussions/${kind}/${targetRef}`;
  const [data, setData] = useState<DiscussionPage | null>(null),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [version, setVersion] = useState(0),
    [busy, setBusy] = useState(false),
    [editing, setEditing] = useState<number | null>(null),
    [replying, setReplying] = useState<number | null>(null),
    [moderating, setModerating] = useState<number | null>(null),
    [threadSettings, setThreadSettings] = useState(false);
  const mutation = useRef(false),
    requestVersion = useRef(0);
  const errorFeedback = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (error) {
      errorFeedback.current?.focus({ preventScroll: true });
      errorFeedback.current?.scrollIntoView({ block: "center" });
    }
  }, [error]);
  useEffect(() => {
    const controller = new AbortController(),
      request = ++requestVersion.current;
    setError("");
    setData(null);
    api<DiscussionPage>(base, { signal: controller.signal })
      .then((result) => {
        if (!controller.signal.aborted && request === requestVersion.current) setData(result);
      })
      .catch((error) => {
        if (!controller.signal.aborted) setError(error.message);
      });
    return () => controller.abort();
  }, [base, version, user?.id]);
  async function change(suffix: string, body: unknown, method = "POST") {
    if (mutation.current) return false;
    mutation.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api(`${base}${suffix}`, { method, body: JSON.stringify(body) });
      setEditing(null);
      setReplying(null);
      setModerating(null);
      setNotice("Discussion updated.");
      setVersion((v) => v + 1);
      return true;
    } catch (error) {
      setError(
        error instanceof ApiError && error.status === 401
          ? "Your session expired. Copy your text before signing in again, then retry your comment."
          : error instanceof Error
            ? error.message
            : "Please try again.",
      );
      return false;
    } finally {
      mutation.current = false;
      setBusy(false);
    }
  }
  async function loadMore() {
    if (!data?.nextBefore || busy || mutation.current) return;
    const cursor = data.nextBefore,
      request = requestVersion.current;
    setBusy(true);
    try {
      const page = await api<DiscussionPage>(`${base}?before=${cursor}`);
      if (request === requestVersion.current)
        setData((current) =>
          current
            ? {
                ...page,
                comments: [...current.comments, ...page.comments].filter(
                  (comment, index, all) => all.findIndex((c) => c.id === comment.id) === index,
                ),
              }
            : page,
        );
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not load comments.");
    } finally {
      setBusy(false);
    }
  }
  async function loadReplies(comment: DiscussionComment) {
    if (busy) return;
    setBusy(true);
    const request = requestVersion.current;
    try {
      const result = await api<{ replies: DiscussionComment[] }>(
        `${base}/comments/${comment.id}/replies${comment.replies.length ? `?after=${comment.replies.at(-1)!.id}` : ""}`,
      );
      if (request === requestVersion.current)
        setData((current) =>
          current
            ? {
                ...current,
                comments: current.comments.map((root) =>
                  root.id === comment.id
                    ? { ...root, replies: [...root.replies, ...result.replies] }
                    : root,
                ),
              }
            : current,
        );
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not load replies.");
    } finally {
      setBusy(false);
    }
  }
  function renderComment(comment: DiscussionComment, reply = false) {
    if (!data) return null;
    return (
      <article
        className={`discussion-comment ${reply ? "is-reply" : ""}`}
        key={comment.id}
        id={`comment-${comment.id}`}
        data-own={comment.owns}
      >
        <CommentAuthor
          name={comment.author?.name ?? "Community comment"}
          avatarUrl={comment.author?.avatarUrl}
          profile={comment.author?.publicId ? `/people/${comment.author.publicId}` : null}
          createdAt={comment.createdAt}
          edited={!!comment.editedAt}
          pinned={comment.pinned}
        />
        {comment.state === "visible" ? (
          <p className="comment-body">{comment.body}</p>
        ) : (
          <>
            <p className="fine">
              {comment.state === "hidden" ? "Hidden by a moderator." : "Removed by the author."}{" "}
              Replies remain in context.
            </p>
            {data.canModerate && comment.body ? (
              <details>
                <summary>Moderator evidence</summary>
                <p className="comment-body">{comment.body}</p>
              </details>
            ) : null}
          </>
        )}
        <div className="comment-actions">
          {user && !data.locked && comment.state === "visible" && !reply ? (
            <button
              className="text-link"
              type="button"
              disabled={busy}
              onClick={() => setReplying(replying === comment.id ? null : comment.id)}
            >
              Reply
            </button>
          ) : null}
          {comment.owns && comment.state === "visible" ? (
            <>
              <button
                className="text-link"
                type="button"
                disabled={busy || data.locked}
                onClick={() => setEditing(editing === comment.id ? null : comment.id)}
              >
                Edit
              </button>
              <button
                className="text-link"
                type="button"
                disabled={busy}
                onClick={() =>
                  void change(`/comments/${comment.id}/remove`, {
                    expectedRevision: comment.revision,
                  })
                }
              >
                Remove
              </button>
            </>
          ) : null}
          {comment.owns && comment.state === "removed" ? (
            <button
              className="text-link"
              type="button"
              disabled={busy || data.locked}
              onClick={() =>
                void change(`/comments/${comment.id}/restore`, {
                  expectedRevision: comment.revision,
                })
              }
            >
              Restore my comment
            </button>
          ) : null}
          {comment.state === "visible" ? (
            <ReportContent target={{ kind: "comment", commentId: comment.id }} />
          ) : null}
          {data.canModerate && comment.state !== "removed" ? (
            <button
              className="text-link"
              type="button"
              disabled={busy}
              onClick={() => setModerating(moderating === comment.id ? null : comment.id)}
            >
              Moderate
            </button>
          ) : null}
        </div>
        {editing === comment.id ? (
          <CommentComposer
            key={`edit-${comment.id}`}
            initial={comment.body ?? ""}
            label="Edit your comment"
            button="Save changes"
            busy={busy}
            onSave={(body) =>
              change(
                `/comments/${comment.id}`,
                { body, expectedRevision: comment.revision },
                "PATCH",
              )
            }
            onCancel={() => setEditing(null)}
          />
        ) : null}
        {replying === comment.id ? (
          <CommentComposer
            label={`Reply to ${comment.author?.name ?? "this comment"}`}
            button="Post reply"
            busy={busy}
            onSave={(body) => change("/comments", { body, parentId: comment.id })}
            onCancel={() => setReplying(null)}
          />
        ) : null}
        {moderating === comment.id ? (
          <ActionForm
            path={`${base}/comments/${comment.id}/moderate`}
            button="Record moderation decision"
            onSaved={() => {
              setModerating(null);
              setVersion((v) => v + 1);
            }}
            encode={(form) => ({ ...Object.fromEntries(form), expectedRevision: comment.revision })}
          >
            <label className="field">
              Action
              <Select aria-label="Comment moderation action" name="action">
                {comment.state === "hidden" ? (
                  <option value="restore">Restore hidden comment</option>
                ) : (
                  <option value="hide">Hide comment</option>
                )}
                {!reply && comment.state === "visible" ? (
                  <option value={comment.pinned ? "unpin" : "pin"}>
                    {comment.pinned ? "Unpin announcement" : "Pin announcement"}
                  </option>
                ) : null}
              </Select>
            </label>
            <TextArea label="Moderation reason" name="note" minLength={10} maxLength={1000} />
          </ActionForm>
        ) : null}
        {!reply ? comment.replies.map((child) => renderComment(child, true)) : null}
        {!reply && comment.replies.length < comment.replyCount ? (
          <button
            className="text-link"
            type="button"
            disabled={busy}
            onClick={() => void loadReplies(comment)}
          >
            Load more replies
          </button>
        ) : null}
      </article>
    );
  }
  return (
    <section
      className="panel discussion"
      id="discussion"
      aria-labelledby={`discussion-${kind}-${targetRef}`}
    >
      <div className="section-head">
        <div className="heading-title-row">
          <h2 id={`discussion-${kind}-${targetRef}`}>Comments</h2>
          <ContextHelp label="About comments">
            <p>
              Add useful context, ask a question or share an observation. Comments do not confirm an
              issue or verify a resolution.
            </p>
          </ContextHelp>
        </div>
        <Icon name="community" />
      </div>
      {error ? (
        <div ref={errorFeedback} tabIndex={-1} className="banner bad" role="alert">
          <p>{error}</p>
          <Link
            className="text-link"
            href={`/login?next=${encodeURIComponent(`${path}#discussion`)}`}
          >
            Sign in again
          </Link>
          <button className="text-link" type="button" onClick={() => setVersion((v) => v + 1)}>
            Reload discussion
          </button>
        </div>
      ) : null}
      {notice ? (
        <p role="status" className="fine">
          {notice}
        </p>
      ) : null}
      {!data && !error ? <div className="skeleton" aria-label="Loading discussion" /> : null}
      {data ? (
        <>
          {data.locked ? (
            <p className="banner">This discussion is locked. Existing comments remain readable.</p>
          ) : null}
          {data.canModerate ? (
            <>
              <button
                className="text-link"
                type="button"
                onClick={() => setThreadSettings(!threadSettings)}
              >
                {data.locked ? "Unlock discussion" : "Lock discussion"}
              </button>
              {threadSettings ? (
                <ActionForm
                  path={`${base}/settings`}
                  button={data.locked ? "Unlock discussion" : "Lock discussion"}
                  onSaved={() => {
                    setThreadSettings(false);
                    setVersion((v) => v + 1);
                  }}
                  encode={(form) => ({
                    note: form.get("note"),
                    locked: !data.locked,
                    expectedRevision: data.revision,
                  })}
                >
                  <TextArea
                    name="note"
                    label="Reason for changing discussion access"
                    minLength={10}
                    maxLength={1000}
                  />
                </ActionForm>
              ) : null}
            </>
          ) : null}
          {user && !data.locked ? (
            <CommentComposer
              label="Add a comment"
              busy={busy}
              onSave={(body) => change("/comments", { body })}
            />
          ) : !user ? (
            <Link
              className="btn-quiet"
              href={`/login?next=${encodeURIComponent(`${path}#discussion`)}`}
            >
              Sign in to comment
            </Link>
          ) : null}
          {!data.comments.length ? (
            <div className="discussion-empty">
              <Icon name="community" />
              <h3>No comments yet</h3>
              <p>Share an observation or ask a question about the activity.</p>
            </div>
          ) : (
            data.comments.map((comment) => renderComment(comment))
          )}
          {data.nextBefore ? (
            <button
              type="button"
              className="btn-quiet"
              disabled={busy}
              onClick={() => void loadMore()}
            >
              Load more comments
            </button>
          ) : null}
        </>
      ) : null}
    </section>
  );
}
