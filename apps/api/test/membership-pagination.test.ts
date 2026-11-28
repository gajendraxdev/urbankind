import test from "node:test";
import assert from "node:assert/strict";
import { sql } from "drizzle-orm";
import { civicFixture } from "./helpers/fixture.ts";

test(
  "membership pages reach every invitation, preserve cursor precision and isolate accounts",
  { timeout: 45000 },
  async (t) => {
    const f = await civicFixture(t),
      owner = await f.login("page-owner@example.test"),
      recipient = await f.login("page-recipient@example.test"),
      other = await f.login("page-other@example.test");
    const org = await f.call(
      "POST",
      "/organisations",
      {
        name: "Pagination collective",
        kind: "collective",
        summary: "Neighbours caring for shared public spaces.",
        about: "A disposable group for testing complete membership discovery.",
        focus: "Public spaces",
        city: "pune",
        neighbourhood: "Central",
        website: "",
        cover: "",
      },
      owner,
    );
    assert.equal(org.status, 201, org.response.body);
    const slug = org.body.data.slug;
    // Fixture-only history, including ties at microsecond precision and more than the old 100 cap.
    await f.db.execute(
      sql`INSERT INTO organisations(slug,name,kind,summary,about,focus,neighbourhood,city,city_slug,cover_url,owner_id) SELECT 'page-extra-'||n,'Page extra '||n,kind,summary,about,focus,neighbourhood,city,city_slug,cover_url,owner_id FROM organisations CROSS JOIN generate_series(1,100) n WHERE slug=${slug}`,
    );
    const [oldest] = await f.db.execute(
      sql`INSERT INTO organisation_invitations(org_id,email,role,created_by,created_at) SELECT id,'page-recipient@example.test','member',owner_id,now()-interval '2 days' FROM organisations WHERE slug=${slug} RETURNING id`,
    );
    await f.db.execute(
      sql`INSERT INTO organisation_invitations(org_id,email,role,created_by,created_at) SELECT id,'page-recipient@example.test','member',owner_id,'2026-11-27T00:00:00.000001Z'::timestamptz+(id%3)*interval '1 microsecond' FROM organisations WHERE slug LIKE 'page-extra-%'`,
    );
    // Ensure the designated original invitation remains the oldest independently of the clock.
    await f.db.execute(
      sql`UPDATE organisation_invitations SET created_at='2026-11-26T00:00:00.000001Z' WHERE id=${oldest.id}`,
    );
    await f.db.execute(
      sql`INSERT INTO organisation_invitations(org_id,email,role,created_by) SELECT id,'page-other@example.test','member',owner_id FROM organisations WHERE slug=${slug}`,
    );
    await f.db.execute(
      sql`INSERT INTO organisation_join_requests(org_id,user_id,status,created_at) SELECT id,'page-recipient@example.test','withdrawn','2026-11-27T00:00:00.000001Z'::timestamptz+(n%3)*interval '1 microsecond' FROM organisations CROSS JOIN generate_series(1,105) n WHERE slug=${slug}`,
    );
    const inbox = (await f.call("GET", "/memberships", undefined, recipient)).body.data;
    assert.equal(inbox.invitations.length, 100);
    assert.ok(inbox.cursors.invitations);
    assert.equal(inbox.totals.invitations, 101);
    let invitationCursor = "";
    for (const kind of ["invitations", "requests"]) {
      const ids: string[] = [];
      let before: string | null = null;
      do {
        const result = await f.call(
          "GET",
          `/memberships/${kind}?limit=17${before ? `&before=${encodeURIComponent(before)}` : ""}`,
          undefined,
          recipient,
        );
        assert.equal(result.status, 200, result.response.body);
        assert.match(String(result.response.headers["cache-control"]), /private/);
        const page = result.body.data;
        assert.equal(page.total, kind === "invitations" ? 101 : 105);
        ids.push(...page.items.map((i: { id: string }) => i.id));
        if (kind === "invitations" && !invitationCursor) invitationCursor = page.nextCursor;
        before = page.nextCursor;
      } while (before);
      assert.equal(ids.length, kind === "invitations" ? 101 : 105);
      assert.equal(new Set(ids).size, ids.length);
      if (kind === "invitations") assert.equal(ids.at(-1), oldest.id);
    }
    assert.equal((await f.call("GET", "/memberships/invitations")).status, 401);
    assert.equal(
      (await f.call("GET", "/memberships/invitations", undefined, other)).body.data.total,
      1,
    );
    assert.equal(
      (
        await f.call(
          "GET",
          `/memberships/requests?before=${invitationCursor}`,
          undefined,
          recipient,
        )
      ).status,
      400,
    );
    for (const query of [
      "limit=0",
      "limit=101",
      "limit=oops",
      "before=garbage",
      "before=",
      "other=value",
    ])
      assert.equal(
        (await f.call("GET", `/memberships/invitations?${query}`, undefined, recipient)).status,
        400,
      );
    const forged =
      "membership1_" +
      Buffer.from(
        JSON.stringify({
          kind: "invitations",
          pending: true,
          at: "2026-02-30T00:00:00.000001Z",
          id: oldest.id,
        }),
      ).toString("base64url");
    assert.equal(
      (await f.call("GET", `/memberships/invitations?before=${forged}`, undefined, recipient))
        .status,
      400,
    );
    const firstPage = (
      await f.call("GET", "/memberships/invitations?limit=17", undefined, recipient)
    ).body.data;
    const anchor = firstPage.items.at(-1);
    await f.db.execute(
      sql`UPDATE organisation_invitations SET status='declined',decided_at=now() WHERE id=${anchor.id}`,
    );
    // A decision on the cursor row cannot move the boundary and skip unseen pending records.
    let boundary = firstPage.nextCursor;
    const remainingPending = new Set<string>();
    do {
      const page = (
        await f.call(
          "GET",
          `/memberships/invitations?limit=17&before=${encodeURIComponent(boundary)}`,
          undefined,
          recipient,
        )
      ).body.data;
      for (const item of page.items) if (item.status === "pending") remainingPending.add(item.id);
      boundary = page.nextCursor;
    } while (boundary);
    assert.equal(remainingPending.size, 101 - firstPage.items.length);
    assert.ok(remainingPending.has(String(oldest.id)));
    const before = (await f.call("GET", `/workspace/${slug}/team`, undefined, owner)).body.data;
    assert.ok(before.membership.invitations.some((i: { id: string }) => i.id === oldest.id));
    assert.equal(
      (
        await f.call(
          "POST",
          `/organisation-invitations/${oldest.id}/respond`,
          { action: "accept" },
          recipient,
        )
      ).status,
      200,
    );
    const after = (await f.call("GET", `/workspace/${slug}/team`, undefined, owner)).body.data;
    assert.equal(after.revision, before.revision + 1);
    assert.equal(after.members.length, 2);
    assert.equal(
      after.membership.invitations.some((i: { id: string }) => i.id === oldest.id),
      false,
    );
    const memberTeam = (await f.call("GET", `/workspace/${slug}/team`, undefined, recipient)).body
      .data;
    assert.equal(memberTeam.role, "member");
    assert.equal(memberTeam.membership, null);
    assert.equal(JSON.stringify(memberTeam).includes("page-other@example.test"), false);
  },
);
