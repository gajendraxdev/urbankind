import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { sql } from "drizzle-orm";
import { createDb, databaseUrl } from "@urbankind/db";
import { civicFixture } from "./helpers/fixture.ts";
import { localSmtp } from "./helpers/local-smtp.ts";

test(
  "notification ownership, unread state and durable workflow email delivery",
  { timeout: 90000 },
  async (t) => {
    const f = await civicFixture(t, { throughMigration: 16 });
    await f.db.execute(
      sql`INSERT INTO profiles(user_id,display_name) VALUES('historical@example.test','Historical')`,
    );
    await f.db.execute(
      sql`INSERT INTO notifications(user_id,title,href) VALUES('historical@example.test','An old update','/city')`,
    );
    for (const file of [
      "0017_notification_delivery",
      "0018_organisation_membership",
      "0019_organisation_support",
      "0020_media_variants",
      "0021_google_photo_jobs",
      "0022_organisation_discovery_indexes",
    ]) {
      const migration = await readFile(
        new URL(`../../../packages/db/drizzle/${file}.sql`, import.meta.url),
        "utf8",
      );
      for (const statement of migration.split("--> statement-breakpoint"))
        if (statement.trim()) await f.db.execute(sql.raw(statement));
    }
    const { query } = await import("../src/domain.ts");
    const { notifyUsers } = await import("../src/services/notifications.ts");
    const { processNextNotification } = await import("../src/services/notification-delivery.ts");
    const { config } = await import("../src/config.ts");
    const owner = await f.login("notice-owner@example.test"),
      other = await f.login("notice-other@example.test");
    const rows = () =>
      query<{ notification_id: number; status: string; attempts: number; error: string | null }>(
        f.db,
        sql`SELECT * FROM notification_deliveries ORDER BY notification_id`,
      );
    await t.test(
      "migration does not backfill old email or rewrite existing notifications",
      async () => {
        assert.equal((await rows()).length, 0);
        const [old] = await query<{ read: boolean; kind: string }>(
          f.db,
          sql`SELECT read,kind FROM notifications WHERE user_id='historical@example.test'`,
        );
        assert.equal(old.read, false);
        assert.equal(old.kind, "activity");
      },
    );
    await t.test("GET is private, reports all unread items and never marks them read", async () => {
      await f.db.execute(
        sql`INSERT INTO notifications(user_id,title,href) SELECT 'notice-owner@example.test','Workflow update','/city' FROM generate_series(1,60)`,
      );
      assert.equal((await f.call("GET", "/notifications")).status, 401);
      const first = await f.call("GET", "/notifications", undefined, owner);
      assert.equal(first.status, 200);
      assert.match(first.response.headers["cache-control"] as string, /private,no-store/);
      assert.equal(first.body.data.unreadCount, 60);
      assert.equal(first.body.data.notifications.length, 50);
      assert.equal(
        (await f.call("GET", "/notifications", undefined, owner)).body.data.unreadCount,
        60,
      );
      assert.equal(
        (await f.call("GET", "/notifications", undefined, other)).body.data.unreadCount,
        0,
      );
      const id = first.body.data.latestId;
      assert.equal((await f.call("POST", `/notifications/${id}/read`, {}, other)).status, 404);
      assert.equal(
        (await f.call("POST", `/notifications/${id}/read`, {}, owner)).body.data.unreadCount,
        59,
      );
      await notifyUsers(f.db, ["notice-owner@example.test"], {
        title: "New arrival",
        href: "/city",
        kind: "activity",
      });
      const marked = await f.call("POST", "/notifications/read", { throughId: id }, owner);
      assert.equal(marked.body.data.unreadCount, 1);
      assert.equal(
        (await f.call("POST", "/notifications/read", { throughId: -1 }, owner)).status,
        400,
      );
      await f.db.execute(sql`DELETE FROM notifications WHERE user_id='notice-owner@example.test'`);
    });
    await t.test(
      "outbox shares the action transaction, deduplicates recipients and excludes discussions",
      async () => {
        await assert.rejects(
          f.db.transaction(async (tx) => {
            await notifyUsers(tx, ["notice-owner@example.test"], {
              title: "Rolled back",
              href: "/city",
              kind: "report_submitted",
            });
            throw new Error("rollback");
          }),
        );
        assert.equal((await rows()).length, 0);
        await notifyUsers(f.db, ["notice-owner@example.test", "notice-owner@example.test", null], {
          title: "Resolution evidence is awaiting review.",
          href: "/issues/resolution",
          kind: "resolution_submitted",
        });
        await notifyUsers(f.db, ["notice-other@example.test"], {
          title: "Reply",
          href: "/city",
          kind: "discussion",
        });
        assert.equal((await rows()).length, 1);
        assert.equal(await processNextNotification(f.db), false);
        assert.equal((await rows())[0].status, "pending");
      },
    );
    await t.test(
      "report submission, moderation, completion and verification queue the right recipients atomically",
      async () => {
        const [before] = await query<{ id: number }>(
          f.db,
          sql`SELECT max(id)::int AS id FROM notifications`,
        );
        const admin = await f.login("profile-admin@example.test"),
          reviewer = await f.login("independent@example.test");
        const photo = await f.uploadImage(owner);
        const submitted = await f.call(
          "POST",
          "/issues",
          {
            title: "Garden litter blocks a shared walkway",
            summary: "Several bags of litter are blocking this shared garden walkway.",
            category: "parks",
            severity: "low",
            neighbourhood: "Central",
            address: "Community garden entrance",
            lat: 18.52,
            lng: 73.85,
            photo,
          },
          owner,
        );
        assert.equal(submitted.status, 201, submitted.response.body);
        const issue = submitted.body.data.issue.slug;
        assert.equal(
          (
            await f.call(
              "POST",
              `/admin/issues/${issue}/moderate`,
              { status: "published", note: "Reviewed the evidence and approved publication." },
              admin,
            )
          ).status,
          200,
        );
        const org = await f.call(
          "POST",
          "/organisations",
          {
            name: "Notification garden group",
            kind: "collective",
            summary: "Neighbours caring for our shared community gardens.",
            about: "An isolated test collective for checking workflow notification recipients.",
            focus: "Gardens",
            city: "pune",
            neighbourhood: "Central",
            website: "",
            cover: "",
          },
          other,
        );
        assert.equal(org.status, 201, org.response.body);
        const organisation = org.body.data.slug;
        assert.equal(
          (await f.call("POST", `/issues/${issue}/adopt`, { organisation }, other)).status,
          200,
        );
        const evidence = await f.uploadImage(other);
        assert.equal(
          (
            await f.call(
              "POST",
              `/issues/${issue}/completion`,
              {
                organisation,
                photo: evidence,
                note: "The walkway was cleared and the litter was collected.",
              },
              other,
            )
          ).status,
          200,
        );
        assert.equal(
          (
            await f.call(
              "POST",
              `/issues/${issue}/verify`,
              { note: "I independently reviewed the completed walkway." },
              owner,
            )
          ).status,
          403,
        );
        assert.equal(
          (
            await f.call(
              "POST",
              `/issues/${issue}/verify`,
              { note: "I independently reviewed the completed walkway." },
              reviewer,
            )
          ).status,
          200,
        );
        const notices = await query<{ kind: string; user_id: string; status: string }>(
          f.db,
          sql`SELECT n.kind,n.user_id,d.status FROM notifications n JOIN notification_deliveries d ON d.notification_id=n.id WHERE n.id>${before.id}`,
        );
        assert.equal(notices.filter((n) => n.kind === "report_submitted").length, 1);
        assert.deepEqual(
          notices
            .filter((n) => n.kind === "resolution_submitted")
            .map((n) => n.user_id)
            .sort(),
          ["notice-other@example.test", "notice-owner@example.test"],
        );
        assert.deepEqual(
          notices
            .filter((n) => n.kind === "resolution_verified")
            .map((n) => n.user_id)
            .sort(),
          ["notice-other@example.test", "notice-owner@example.test"],
        );
        assert.ok(notices.every((n) => n.status === "pending"));
        assert.equal(await processNextNotification(f.db), false);
        await f.db.execute(sql`DELETE FROM notifications WHERE id>${before.id}`);
      },
    );
    const smtp = await localSmtp();
    t.after(() => smtp.close());
    config.smtpHost = "127.0.0.1";
    config.smtpPort = smtp.port;
    config.smtpUser = "";
    config.smtpPass = "";
    config.smtpSecure = false;
    config.emailFrom = "UrbanKind <test@example.test>";
    config.webOrigin = "https://urbankind.example.test";
    process.env.EMAIL_PROVIDER = "smtp";
    await t.test(
      "concurrent workers claim once and deliver a real local SMTP message",
      async () => {
        const [schema] = await query<{ name: string }>(f.db, sql`SELECT current_schema() AS name`);
        assert.match(schema.name, /^uk_test_[a-f0-9]{16}$/);
        const second = createDb(databaseUrl());
        let outcomes: boolean[];
        try {
          await second.execute(sql.raw(`SET search_path TO ${schema.name}`));
          outcomes = await Promise.all([
            processNextNotification(f.db),
            processNextNotification(second),
          ]);
        } finally {
          await second.$client.end();
        }
        assert.equal(outcomes.filter(Boolean).length, 1);
        assert.equal(smtp.messages.length, 1);
        const message = smtp.messages[0].replace(/=\n/g, "").replace(/\n /g, " ");
        assert.match(message, /notice-owner@example.test/);
        assert.match(message, /Resolution evidence is awaiting review/);
        assert.match(message, /https:\/\/urbankind.example.test\/issues\/resolution/);
        assert.match(message, /Message-ID: <notification-/);
        assert.equal((await rows())[0].status, "sent");
      },
    );
    await t.test(
      "email opt-out is account-scoped and applies to both pending and future jobs",
      async () => {
        await notifyUsers(f.db, ["notice-owner@example.test"], {
          title: "Pending",
          href: "/city",
          kind: "activity",
        });
        assert.equal(
          (await f.call("PATCH", "/me/notification-preferences", { email: false })).status,
          401,
        );
        assert.equal(
          (await f.call("PATCH", "/me/notification-preferences", { email: false }, owner)).status,
          200,
        );
        assert.equal(
          (await f.call("GET", "/me", undefined, owner)).body.data.user.notificationEmails,
          false,
        );
        assert.equal(
          (await f.call("GET", "/me", undefined, other)).body.data.user.notificationEmails,
          true,
        );
        await processNextNotification(f.db);
        assert.equal((await rows())[1].status, "skipped");
        await notifyUsers(f.db, ["notice-owner@example.test"], {
          title: "In-app only",
          href: "/city",
          kind: "activity",
        });
        assert.equal((await rows()).length, 2);
        await f.call("PATCH", "/me/notification-preferences", { email: true }, owner);
      },
    );
    await t.test(
      "provider failure retries safely, recovers crashed leases and stops after five attempts",
      async () => {
        await notifyUsers(f.db, ["notice-owner@example.test"], {
          title: "Retry",
          href: "/city",
          kind: "activity",
        });
        smtp.behavior.reject = true;
        await processNextNotification(f.db);
        let job = (await rows())[2];
        assert.equal(job.status, "pending");
        assert.equal(job.attempts, 1);
        assert.doesNotMatch(job.error ?? "", /password|550/i);
        await f.db.execute(
          sql`UPDATE notification_deliveries SET status='processing',locked_at=now()-interval '3 minutes' WHERE notification_id=${job.notification_id}`,
        );
        smtp.behavior.reject = false;
        await processNextNotification(f.db);
        job = (await rows())[2];
        assert.equal(job.status, "sent");
        assert.equal(job.attempts, 2);
        await notifyUsers(f.db, ["notice-owner@example.test"], {
          title: "Final attempt",
          href: "/city",
          kind: "activity",
        });
        smtp.behavior.reject = true;
        await f.db.execute(
          sql`UPDATE notification_deliveries SET attempts=4 WHERE status='pending'`,
        );
        await processNextNotification(f.db);
        assert.equal((await rows())[3].status, "failed");
        assert.equal(await processNextNotification(f.db), false);
        smtp.behavior.reject = false;
      },
    );
    await t.test("expired and external-link jobs are not delivered", async () => {
      const count = smtp.messages.length;
      await notifyUsers(f.db, ["notice-owner@example.test"], {
        title: "Old",
        href: "/city",
        kind: "activity",
      });
      await f.db.execute(
        sql`UPDATE notifications SET created_at=now()-interval '4 days' WHERE title='Old'`,
      );
      await processNextNotification(f.db);
      assert.equal((await rows())[4].status, "skipped");
      await notifyUsers(f.db, ["notice-owner@example.test"], {
        title: "External",
        href: "https://other.example.test",
        kind: "activity",
      });
      await processNextNotification(f.db);
      assert.equal((await rows())[5].status, "pending");
      assert.equal(smtp.messages.length, count);
    });
    await t.test("Resend retries reuse the same idempotency key and message", async () => {
      const original = globalThis.fetch,
        requests: { key: string | null; body: unknown }[] = [];
      globalThis.fetch = async (url, init) => {
        assert.equal(String(url), "https://api.resend.com/emails");
        requests.push({
          key: new Headers(init?.headers).get("Idempotency-Key"),
          body: JSON.parse(String(init?.body)),
        });
        return new Response(JSON.stringify({ id: "local-provider-receipt" }), { status: 200 });
      };
      try {
        config.emailKey = "synthetic-email-key";
        process.env.EMAIL_PROVIDER = "resend";
        await notifyUsers(f.db, ["notice-owner@example.test"], {
          title: "Resend retry",
          href: "/city",
          kind: "activity",
        });
        await processNextNotification(f.db);
        await f.db.execute(
          sql`UPDATE notification_deliveries SET status='processing',locked_at=now()-interval '3 minutes' WHERE notification_id IN (SELECT id FROM notifications WHERE title='Resend retry')`,
        );
        await processNextNotification(f.db);
        assert.equal(requests.length, 2);
        assert.match(requests[0].key ?? "", /^notification\/[a-f0-9]{64}$/);
        assert.deepEqual(requests[0], requests[1]);
      } finally {
        globalThis.fetch = original;
        config.emailKey = "";
        process.env.EMAIL_PROVIDER = "smtp";
      }
    });
  },
);
