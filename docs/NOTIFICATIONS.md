# Notifications

The inbox and header bell share one account-scoped store. They refresh every 20 seconds while visible, on focus/reconnect and after navigation. Unread totals cover all notifications; the inbox returns the newest 50. Opening the inbox does not mark anything read. Opening an item marks that item. Mark all as read applies through the newest ID observed when clicked, preserving newer arrivals. Errors preserve the last known state. Account changes clear private client state.

## Workflow email

New report submissions, publication decisions, adoption, completion evidence and independent verification create in-app notifications. Completion notifies the reporter and submitting actor; verification notifies the reporter and completing actor, deduplicating recipients. Mission registrations and existing organisation, authority, mission-management and pledge notifications also use the delivery queue. Discussion notifications remain in-app only, with their separate preference.

Migration `0017_notification_delivery.sql` adds an email preference, notification kinds and a durable outbox. An AFTER INSERT trigger queues eligible new notifications in the action's transaction. Rollbacks cannot leave email jobs. There is no historical email backfill or seed-content update. Existing remarks, photos, ownership and identities are preserved.

Settings > Notifications includes Email updates, enabled by default. Opt-out prevents new email jobs and skips pending jobs when claimed. Sign-in codes are independent. Preferences are owner-only and server enforced.

Organisation invitations and join-request decisions also produce transactional notifications. An invitation can explicitly queue email before the recipient has an account, without granting access. The outbox links that job to its invitation and skips cancelled, answered or expired invitations at delivery time. Existing accounts retain their email preference. See [membership flows](ORGANISATION_MEMBERSHIP.md).

The existing worker sends at most one queued email per loop through server-configured SMTP or Resend. Image processing and cleanup remain active. Missing/disabled email configuration pauses delivery without failing actions. An in-flight message cannot be recalled. No new environment variables or browser keys are required. See [integration setup](INTEGRATIONS.md).

## Reliability and operations

Atomic claims use `FOR UPDATE SKIP LOCKED`, a unique lease and a two-minute recovery window. SMTP has bounded connection/socket/send timeouts; Resend times out after 12 seconds. Failures retry up to five attempts with exponential delay beginning at 30 seconds. Exhausted jobs stay failed for inspection. Notifications older than three days are skipped. Restoring email settings resumes eligible pending jobs; it does not automatically retry failed jobs.

`sent` means provider acceptance, not inbox placement. Delivery is at least once: a crash after SMTP acceptance but before database acknowledgement can duplicate a message. SMTP receives a stable Message-ID. Resend receives a stable Idempotency-Key within its provider window. Keep the origin and sender stable while jobs are pending. See [Nodemailer message configuration](https://nodemailer.com/message) and [Resend idempotency](https://resend.com/docs/dashboard/emails/idempotency-keys).

Inspect health without exposing recipients:

```sql
SELECT status, count(*), min(available_at)
FROM notification_deliveries
GROUP BY status;
```

Failure details exclude credentials and provider responses. Deleting a notification cascades to its delivery. In-app visibility is independent of email acceptance. Readiness requires the new migration before traffic activation.

## Verification

`apps/api/test/notifications.test.ts` uses a disposable schema and loopback-only SMTP. It covers migration/no backfill, account isolation, unread totals, read watermarks, rollback, actual report/completion/verification routes, recipient deduplication, concurrent claims, opt-out, retries, lease recovery and expiry. Client-store tests cover stale polls, failures and account changes. No live provider or recipient is contacted; inbox placement requires operator validation.
