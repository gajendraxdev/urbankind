import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { civicFixture } from "./helpers/fixture.ts";
import { inviteMember } from "./helpers/membership.ts";

test(
  "mock support lifecycle, recipient isolation and permission boundaries",
  { timeout: 90000 },
  async (t) => {
    const f = await civicFixture(t),
      owner = await f.login("support-owner@example.test"),
      donor = await f.login("support-donor@example.test"),
      other = await f.login("support-other@example.test"),
      manager = await f.login("support-manager@example.test"),
      admin = await f.login("profile-admin@example.test");
    const created = await f.call(
      "POST",
      "/organisations",
      {
        name: "Support collective",
        kind: "collective",
        summary: "Neighbours caring for our shared community spaces.",
        about: "An isolated organisation for testing support payment workflows.",
        focus: "Public spaces",
        city: "pune",
        neighbourhood: "Central",
        website: "",
        cover: "",
      },
      owner,
    );
    assert.equal(created.status, 201, created.response.body);
    const slug = created.body.data.slug;
    await inviteMember(f.call, slug, "support-manager@example.test", "admin", owner, manager);
    const org = (await f.db.execute(sql`SELECT id FROM organisations WHERE slug=${slug}`))[0];
    const [mission] = await f.db.execute(
      sql`INSERT INTO missions(slug,org_id,title,summary,neighbourhood,address,lat,lng,starts_at,volunteer_goal,photo_url,safety,bring,city_slug) VALUES('support-event',${org.id},'Community garden event','Neighbours joining a community garden cleanup.','Central','Public garden',18.52,73.85,now()+interval '2 days',20,'/media/park.jpg','Bring gloves and safe shoes.','Gloves','pune') RETURNING id`,
    );
    const [campaign] = await f.db.execute(
      sql`INSERT INTO campaigns(slug,mission_id,org_id,title,summary,target_inr) VALUES('support-campaign',${mission.id},${org.id},'Community garden budget','Supplies for the community garden cleanup.',5000) RETURNING id`,
    );
    await f.db.execute(
      sql`INSERT INTO campaign_items(campaign_id,label,estimate_inr,sort_order) VALUES(${campaign.id},'Equipment',5000,0)`,
    );
    const input = (kind = "organisation", target = slug, amount = 500) => ({
      kind,
      slug: target,
      amount,
      requestKey: randomUUID(),
    });
    const make = (b: ReturnType<typeof input>, cookie = donor) =>
      f.call("POST", "/donation-orders", b, cookie);
    const finish = (id: string, outcome = "success", cookie = donor) =>
      f.call("POST", `/donation-orders/${id}/complete`, { outcome }, cookie);
    const workspace = (cookie = owner) =>
      f.call("GET", `/workspace/${slug}/support`, undefined, cookie);
    await t.test("identity review and explicit owner enablement guard direct support", async () => {
      assert.equal(
        (await f.call("GET", `/support/organisation/${slug}`)).body.data.available,
        false,
      );
      assert.equal((await make(input())).status, 409);
      assert.equal(
        (
          await f.call(
            "POST",
            `/organisations/${slug}/support-settings`,
            { enabled: true, message: "Help us care for shared spaces.", expectedRevision: 0 },
            owner,
          )
        ).status,
        409,
      );
      await f.db.execute(
        sql`UPDATE organisations SET verified=true,verification_status='verified' WHERE id=${org.id}`,
      );
      assert.equal(
        (await f.call("GET", "/support/mission/support-event")).body.data.available,
        false,
      );
      assert.equal(
        (await f.call("GET", "/support/campaign/support-campaign")).body.data.available,
        true,
        "An itemised campaign is separate from organisation direct support.",
      );
      assert.equal(
        (await f.call("GET", `/support/organisation/${slug}`)).body.data.available,
        false,
      );
      for (const cookie of [manager, donor, admin])
        assert.equal(
          (
            await f.call(
              "POST",
              `/organisations/${slug}/support-settings`,
              { enabled: true, expectedRevision: 0 },
              cookie,
            )
          ).status,
          403,
        );
      assert.equal(
        (
          await f.call(
            "POST",
            `/organisations/${slug}/support-settings`,
            { enabled: true, message: "Help us care for shared spaces.", expectedRevision: 0 },
            owner,
          )
        ).status,
        200,
      );
      assert.equal(
        (
          await f.call(
            "POST",
            `/organisations/${slug}/support-settings`,
            { enabled: false, expectedRevision: 0 },
            owner,
          )
        ).status,
        409,
      );
      assert.equal(
        (await f.call("GET", `/support/organisation/${slug}`)).body.data.available,
        true,
      );
      assert.equal(
        (await f.call("GET", "/support/mission/support-event")).body.data.available,
        true,
      );
      assert.equal(
        (
          await f.call(
            "POST",
            `/organisations/${slug}/support-settings`,
            { enabled: false, expectedRevision: 1 },
            owner,
          )
        ).status,
        200,
      );
      for (const path of [`/support/organisation/${slug}`, "/support/mission/support-event"])
        assert.equal((await f.call("GET", path)).body.data.available, false);
      assert.equal((await make(input())).status, 409);
      assert.equal(
        (await f.call("GET", "/support/campaign/support-campaign")).body.data.available,
        true,
      );
      assert.equal(
        (
          await f.call(
            "POST",
            `/organisations/${slug}/support-settings`,
            { enabled: true, expectedRevision: 2 },
            owner,
          )
        ).status,
        200,
      );
      assert.equal((await workspace(manager)).body.data.canManageSettings, false);
      assert.equal((await workspace(donor)).status, 403);
    });
    let orderId = "";
    await t.test(
      "owned order creation is idempotent and never accepts recipient or provider overrides",
      async () => {
        assert.equal((await f.call("POST", "/donation-orders", input())).status, 401);
        const body = input();
        const results = await Promise.all([make(body), make(body)]);
        assert.deepEqual(
          results.map((r) => r.status),
          [201, 201],
        );
        assert.equal(results[0].body.data.id, results[1].body.data.id);
        orderId = results[0].body.data.id;
        assert.equal(results[0].body.data.mode, "mock");
        assert.equal(results[0].body.data.status, "pending");
        assert.equal(results[0].body.data.organisation.slug, slug);
        assert.equal((await make({ ...body, amount: 1000 })).status, 409);
        assert.equal(
          (
            await f.call(
              "POST",
              "/donation-orders",
              { ...input(), orgId: 999, mode: "live" },
              donor,
            )
          ).status,
          400,
        );
        for (const amount of [0, 99, 100.5, 50001])
          assert.equal((await make(input("organisation", slug, amount))).status, 400);
        for (const cookie of [other, admin])
          assert.equal(
            (await f.call("GET", `/donation-orders/${orderId}`, undefined, cookie)).status,
            404,
          );
        assert.equal(
          (await f.call("GET", `/donation-orders/${orderId}`, undefined, owner)).body.data
            .canManage,
          false,
        );
        for (const cookie of [owner, manager, other, admin])
          assert.equal((await finish(orderId, "success", cookie)).status, 404);
      },
    );
    await t.test(
      "mock success is atomic, idempotent, notified and separate from real funds",
      async () => {
        const before = (
          await f.db.execute(
            sql`SELECT count(*)::int AS n FROM notifications WHERE kind='support_payment'`,
          )
        )[0].n;
        const results = await Promise.all([finish(orderId), finish(orderId)]);
        assert.deepEqual(
          results.map((r) => r.status),
          [200, 200],
        );
        assert.equal((await finish(orderId, "failure")).status, 409);
        assert.equal(
          (await f.call("POST", `/donation-orders/${orderId}/cancel`, {}, donor)).status,
          409,
        );
        const after = (await workspace()).body.data;
        assert.equal(after.totals.mockAmount, 500);
        assert.equal(after.totals.mockCount, 1);
        assert.equal(after.totals.realAmount, 0);
        assert.equal(
          (
            await f.db.execute(
              sql`SELECT count(*)::int AS n FROM notifications WHERE kind='support_payment'`,
            )
          )[0].n,
          Number(before) + 2,
        );
        assert.equal(
          (
            await f.db.execute(
              sql`SELECT count(*)::int AS n FROM audit_logs WHERE action='support.mock.succeeded'`,
            )
          )[0].n,
          1,
        );
        const publicTarget = (await f.call("GET", `/support/organisation/${slug}`)).body.data;
        assert.equal(publicTarget.mockTotal, 500);
        assert.equal(publicTarget.realTotal, 0);
        assert.equal("donorName" in publicTarget, false);
      },
    );
    await t.test("failed, cancelled and expired attempts cannot become successful", async () => {
      for (const decision of ["failure", "cancel"]) {
        const id = (await make(input())).body.data.id;
        const r =
          decision === "cancel"
            ? await f.call("POST", `/donation-orders/${id}/cancel`, {}, donor)
            : await finish(id, "failure");
        assert.equal(r.status, 200);
        assert.equal(r.body.data.status, decision === "cancel" ? "cancelled" : "failed");
        assert.equal((await finish(id)).status, 409);
      }
      const expired = (await make(input())).body.data.id;
      await f.db.execute(
        sql`UPDATE donation_orders SET expires_at=now()-interval '1 second' WHERE id=${expired}`,
      );
      assert.equal((await finish(expired)).status, 409);
      assert.equal(
        (await f.call("GET", `/donation-orders/${expired}`, undefined, donor)).body.data.status,
        "expired",
      );
      assert.equal((await workspace()).body.data.totals.mockAmount, 500);
    });
    await t.test(
      "event and campaign support resolves the same organiser and updates budget progress",
      async () => {
        const event = (await make(input("mission", "support-event", 300))).body.data;
        assert.equal(event.organisation.slug, slug);
        assert.equal((await finish(event.id)).status, 200);
        const campaignOrder = (await make(input("campaign", "support-campaign", 700))).body.data;
        assert.equal((await finish(campaignOrder.id)).status, 200);
        const target = (await f.call("GET", "/support/campaign/support-campaign")).body.data;
        assert.equal(target.target, 5000);
        assert.equal(target.mockTotal, 700);
        assert.equal(target.budget[0].estimate, 5000);
        assert.equal(
          (await f.call("GET", "/campaigns/support-campaign")).body.data.campaign.raised,
          700,
        );
        assert.equal(
          (await f.call("GET", "/campaigns?scope=everywhere")).body.data.campaigns.find(
            (c: { slug: string }) => c.slug === "support-campaign",
          ).raised,
          700,
        );
        const pending = (await make(input("mission", "support-event"))).body.data.id;
        await f.db.execute(sql`UPDATE missions SET status='cancelled' WHERE id=${mission.id}`);
        assert.equal(
          (
            await f.call(
              "POST",
              "/campaigns/contribute",
              { slug: "support-campaign", amount: 500 },
              donor,
            )
          ).status,
          410,
        );
        assert.equal((await finish(pending)).status, 409);
        assert.equal((await make(input("campaign", "support-campaign"))).status, 409);
        assert.equal(
          (await f.call("GET", "/support/mission/support-event")).body.data.available,
          false,
        );
        assert.equal(
          (await f.call("POST", `/donation-orders/${pending}/cancel`, {}, donor)).status,
          200,
        );
      },
    );
    await t.test(
      "revoked identity blocks checkout and the legacy payment path cannot bypass it",
      async () => {
        const pending = (await make(input())).body.data.id;
        await f.db.execute(
          sql`UPDATE organisations SET verified=false,verification_status='rejected' WHERE id=${org.id}`,
        );
        assert.equal((await finish(pending)).status, 409);
        assert.equal((await make(input())).status, 409);
        assert.equal(
          (
            await f.call(
              "POST",
              "/campaigns/contribute",
              { slug: "support-campaign", amount: 500 },
              donor,
            )
          ).status,
          410,
        );
        assert.equal(
          (
            await f.db.execute(
              sql`SELECT count(*)::int AS n FROM contributions WHERE campaign_id=${campaign.id}`,
            )
          )[0].n,
          0,
        );
        assert.equal(
          (await f.call("POST", `/donation-orders/${pending}/cancel`, {}, donor)).status,
          200,
        );
      },
    );
    await t.test(
      "payment histories page safely without exposing other accounts or recipient emails",
      async () => {
        const first = (await f.call("GET", "/me/donations?limit=2", undefined, donor)).body.data;
        assert.ok(first.nextCursor);
        assert.equal(first.items.length, 2);
        const next = (
          await f.call("GET", `/me/donations?limit=2&before=${first.nextCursor}`, undefined, donor)
        ).body.data;
        assert.equal(
          next.items.some((i: { id: string }) =>
            first.items.some((p: { id: string }) => p.id === i.id),
          ),
          false,
        );
        assert.equal(
          (await f.call("GET", `/me/donations?before=${first.nextCursor}`, undefined, other))
            .status,
          409,
        );
        assert.equal((await f.call("GET", "/me/donations", undefined, other)).body.data.total, 0);
        assert.equal(
          JSON.stringify((await workspace()).body.data.orders).includes(
            "support-donor@example.test",
          ),
          false,
        );
        assert.equal((await f.call("GET", "/me/donations?limit=61", undefined, donor)).status, 400);
        assert.equal((await f.call("GET", "/me/donations")).status, 401);
      },
    );
  },
);
