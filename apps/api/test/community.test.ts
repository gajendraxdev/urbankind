import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { civicFixture } from "./helpers/fixture.ts";
import { personalDetailsSchema } from "@urbankind/shared";

test(
  "discussions enforce ownership, visibility, one-level replies, moderation and notification preferences",
  { timeout: 90000 },
  async (t) => {
    const f = await civicFixture(t),
      owner = await f.login("discussion-owner@example.test"),
      other = await f.login("discussion-other@example.test"),
      admin = await f.login("profile-admin@example.test");
    await f.db.execute(
      sql`INSERT INTO issues(slug,title,summary,category,severity,neighbourhood,address,lat,lng,status,photo_url,reporter_name,reporter_id,city_slug,publication_status) VALUES('discussion-report','A useful report','A public issue for discussion tests.','waste','medium','Central','Main street',18.52,73.85,'reported','','Neighbour','discussion-owner@example.test','pune','published')`,
    );
    const base = "/discussions/issue/discussion-report",
      comment = async (body: string, cookie = other, parentId?: number) =>
        f.call("POST", `${base}/comments`, { body, ...(parentId ? { parentId } : {}) }, cookie);
    assert.equal(
      (await f.call("POST", `${base}/comments`, { body: "Anonymous comment" })).status,
      401,
    );
    assert.equal((await f.call("GET", base)).body.data.comments.length, 0);
    const first = await comment("<script>This is plain text</script>");
    assert.equal(first.status, 201, first.response.body);
    const id = first.body.data.id;
    assert.equal(
      (await f.call("GET", "/notifications", undefined, owner)).body.data.notifications.length,
      1,
    );
    const reply = await comment("My own reply", other, id);
    assert.equal(reply.status, 201);
    assert.equal((await comment("Nested reply", other, reply.body.data.id)).status, 409);
    assert.equal(
      (
        await f.call(
          "PATCH",
          `${base}/comments/${id}`,
          { body: "Forged edit", expectedRevision: 1 },
          owner,
        )
      ).status,
      403,
    );
    assert.equal(
      (
        await f.call(
          "PATCH",
          `${base}/comments/${id}`,
          { body: "Edited observation", expectedRevision: 1 },
          other,
        )
      ).status,
      200,
    );
    assert.equal(
      (
        await f.call(
          "PATCH",
          `${base}/comments/${id}`,
          { body: "Stale observation", expectedRevision: 1 },
          other,
        )
      ).status,
      409,
    );
    let page = (await f.call("GET", base)).body.data;
    assert.equal(page.comments[0].body, "Edited observation");
    assert.ok(page.comments[0].editedAt);
    assert.equal(page.comments[0].replies.length, 1);
    assert.equal(page.comments[0].author.publicId, null);
    assert.ok(!JSON.stringify(page).includes("@example.test"));
    assert.equal(
      (
        await f.call(
          "POST",
          `${base}/settings`,
          { locked: true, note: "Pause for moderation review", expectedRevision: 1 },
          owner,
        )
      ).status,
      403,
    );
    assert.equal(
      (
        await f.call(
          "POST",
          `${base}/settings`,
          { locked: true, note: "Pause for moderation review", expectedRevision: 1 },
          admin,
        )
      ).status,
      200,
    );
    assert.equal((await comment("A locked discussion attempt")).status, 409);
    assert.equal(
      (await f.call("POST", `${base}/comments/${id}/remove`, { expectedRevision: 2 }, other))
        .status,
      200,
    );
    page = (await f.call("GET", base)).body.data;
    assert.equal(page.comments[0].body, null);
    assert.equal(page.comments[0].author, null);
    assert.equal(page.comments[0].replies.length, 1);
    assert.equal(
      (await f.call("POST", `${base}/comments/${id}/restore`, { expectedRevision: 3 }, other))
        .status,
      409,
    );
    assert.equal(
      (
        await f.call(
          "POST",
          `${base}/settings`,
          { locked: false, note: "Review complete, conversation reopened", expectedRevision: 2 },
          admin,
        )
      ).status,
      200,
    );
    assert.equal(
      (await f.call("POST", `${base}/comments/${id}/restore`, { expectedRevision: 3 }, other))
        .status,
      200,
    );
    assert.equal(
      (
        await f.call(
          "POST",
          `${base}/comments/${id}/moderate`,
          { action: "hide", note: "This comment needs moderation", expectedRevision: 4 },
          admin,
        )
      ).status,
      200,
    );
    assert.equal(
      (await f.call("POST", `${base}/comments/${id}/restore`, { expectedRevision: 5 }, other))
        .status,
      409,
    );
    await f.call("PATCH", "/me/discussion-preferences", { enabled: false }, owner);
    assert.equal((await comment("A second observation")).status, 201);
    assert.equal(
      (await f.call("GET", "/notifications", undefined, owner)).body.data.notifications.length,
      1,
    );
    await f.db.execute(
      sql`UPDATE issues SET publication_status='review' WHERE slug='discussion-report'`,
    );
    assert.equal((await f.call("GET", base, undefined, other)).status, 404);
    assert.equal((await comment("A private issue attempt", owner)).status, 404);
  },
);

test(
  "link audiences, abuse review, blocked destination reuse and explicit republishing",
  { timeout: 90000 },
  async (t) => {
    const f = await civicFixture(t),
      owner = await f.login("link-owner@example.test"),
      other = await f.login("link-other@example.test"),
      admin = await f.login("profile-admin@example.test");
    const created = await f.call(
      "POST",
      "/organisations",
      {
        name: "Link community",
        kind: "collective",
        summary: "A neighbourhood community group",
        about: "We coordinate useful neighbourhood work together.",
        focus: "Waste",
        city: "pune",
        neighbourhood: "Central",
        cover: "",
        website: "",
      },
      owner,
    );
    assert.equal(created.status, 201, created.response.body);
    const slug = created.body.data.slug;
    const link = {
      id: randomUUID(),
      platform: "discord",
      label: "Members community",
      url: "https://discord.gg/member-invite",
      published: true,
      audience: "members",
    };
    assert.equal((await f.editOrganisation(slug, { links: [link] }, owner)).status, 200);
    assert.equal(
      (await f.call("GET", `/organisations/${slug}`)).body.data.organisation.links.length,
      0,
    );
    assert.equal(
      (await f.call("GET", `/organisations/${slug}`, undefined, owner)).response.headers[
        "cache-control"
      ],
      "private,no-store",
    );
    assert.equal(
      (await f.call("GET", `/organisations/${slug}`, undefined, other)).body.data.organisation.links
        .length,
      0,
    );
    assert.equal(
      (await f.call("GET", `/organisations/${slug}`, undefined, owner)).body.data.organisation.links
        .length,
      1,
    );
    assert.equal(
      (
        await f.call(
          "POST",
          "/community/reports",
          {
            kind: "organisation_link",
            ref: slug,
            linkId: link.id,
            reason: "Suspicious community destination",
          },
          other,
        )
      ).status,
      404,
    );
    await f.editOrganisation(slug, { links: [{ ...link, audience: "public" }] }, owner);
    assert.equal((await f.editOrganisation(slug, { website: link.url }, owner)).status, 200);
    const report = {
      kind: "organisation_link",
      ref: slug,
      linkId: link.id,
      reason: "This link impersonates another group",
    };
    assert.equal((await f.call("POST", "/community/reports", report, other)).status, 201);
    assert.equal((await f.call("POST", "/community/reports", report, other)).status, 409);
    assert.equal((await f.call("GET", "/admin/community/reports", undefined, other)).status, 403);
    const queue = (await f.call("GET", "/admin/community/reports", undefined, admin)).body.data
      .reports;
    assert.equal(
      (
        await f.call(
          "POST",
          `/admin/community/reports/${queue[0].id}/decision`,
          {
            action: "block_link",
            note: "Confirmed misleading invite destination",
            expectedRevision: queue[0].revision,
          },
          admin,
        )
      ).status,
      200,
    );
    assert.equal(
      (await f.call("GET", `/organisations/${slug}`)).body.data.organisation.links.length,
      0,
    );
    assert.equal(
      (
        await f.editOrganisation(
          slug,
          { links: [{ ...link, id: randomUUID(), audience: "public" }] },
          owner,
        )
      ).status,
      409,
    );
    assert.equal(
      (await f.call("GET", `/organisations/${slug}`)).body.data.organisation.website,
      null,
    );
    assert.equal((await f.editOrganisation(slug, { website: link.url }, owner)).status, 409);
    assert.equal(
      (await f.editOrganisation(slug, { website: link.url + "#republish" }, owner)).status,
      409,
    );
    const block = (await f.call("GET", "/admin/community/blocked-links", undefined, admin)).body
      .data.links[0];
    assert.equal(
      (
        await f.call(
          "POST",
          `/admin/community/blocked-links/${block.id}/unblock`,
          { note: "Invite ownership was verified manually", expectedRevision: block.revision },
          admin,
        )
      ).status,
      200,
    );
    assert.equal(
      (await f.call("GET", `/organisations/${slug}`)).body.data.organisation.links.length,
      0,
    );
    assert.equal(
      (await f.editOrganisation(slug, { links: [{ ...link, audience: "public" }] }, owner)).status,
      200,
    );
    assert.equal(
      (await f.call("GET", `/organisations/${slug}`)).body.data.organisation.links.length,
      1,
    );
    const unicodeUrl =
      "https://example.test/" +
      Array.from({ length: 350 }, (_, i) => String.fromCodePoint(0x4e00 + i)).join("");
    const unicodeLink = { ...link, platform: "website", audience: "public", url: unicodeUrl };
    assert.equal((await f.editOrganisation(slug, { links: [unicodeLink] }, owner)).status, 200);
    assert.equal(
      (
        await f.call(
          "POST",
          "/community/reports",
          { ...report, reason: "Review this destination with a long encoded path" },
          other,
        )
      ).status,
      201,
    );
    const unicodeReport = (await f.call("GET", "/admin/community/reports", undefined, admin)).body
      .data.reports[0];
    const replacement = { ...unicodeLink, url: "https://example.test/replacement" };
    assert.equal(
      (await f.editOrganisation(slug, { links: [replacement], website: replacement.url }, owner))
        .status,
      200,
    );
    assert.equal(
      (
        await f.call(
          "POST",
          `/admin/community/reports/${unicodeReport.id}/decision`,
          {
            action: "block_link",
            note: "Confirmed reported destination should be blocked",
            expectedRevision: unicodeReport.revision,
          },
          admin,
        )
      ).status,
      200,
    );
    assert.equal(
      (await f.call("GET", `/organisations/${slug}`)).body.data.organisation.links[0].url,
      replacement.url,
    );
    assert.equal(
      (await f.call("GET", `/organisations/${slug}`)).body.data.organisation.website,
      replacement.url,
    );
    assert.equal(
      (await f.editOrganisation(slug, { links: [{ ...unicodeLink, id: randomUUID() }] }, owner))
        .status,
      409,
    );
  },
);

test(
  "organisation discussion boundaries, pagination, abuse snapshots and database rate limits",
  { timeout: 90000 },
  async (t) => {
    const f = await civicFixture(t),
      owner = await f.login("thread-owner@example.test"),
      other = await f.login("thread-other@example.test"),
      admin = await f.login("profile-admin@example.test");
    const result = await f.db.execute(
      sql`INSERT INTO organisations(slug,name,kind,summary,about,focus,neighbourhood,city,city_slug,cover_url,owner_id) VALUES('discussion-org','Discussion organisation','collective','A useful community group','Working together for the neighbourhood','Waste','Central','Pune','pune','','thread-owner@example.test') RETURNING id`,
    );
    const orgId = Number(Array.from(result)[0].id);
    await f.db.execute(
      sql`INSERT INTO organisation_members(org_id,user_id,role) VALUES(${orgId},'thread-owner@example.test','owner')`,
    );
    const posts = await f.db.execute(
      sql`INSERT INTO posts(org_id,author_id,city_slug,body) VALUES(${orgId},'thread-owner@example.test','pune','A useful organisation update.') RETURNING id`,
    );
    const postId = Number(Array.from(posts)[0].id),
      base = `/discussions/post/${postId}`;
    assert.equal(
      (
        await f.call(
          "POST",
          `${base}/settings`,
          { locked: true, note: "Organiser paused this discussion", expectedRevision: 1 },
          other,
        )
      ).status,
      403,
    );
    assert.equal(
      (
        await f.call(
          "POST",
          `${base}/settings`,
          { locked: false, note: "Organiser allows this discussion", expectedRevision: 1 },
          owner,
        )
      ).status,
      200,
    );
    const first = await f.call("POST", `${base}/comments`, { body: "A comment to review" }, other);
    assert.equal(first.status, 201);
    const id = first.body.data.id;
    assert.equal(
      (
        await f.call(
          "POST",
          "/community/reports",
          { kind: "comment", commentId: id, reason: "This observation needs context" },
          owner,
        )
      ).status,
      201,
    );
    await f.call(
      "PATCH",
      `${base}/comments/${id}`,
      { body: "Updated observation with context", expectedRevision: 1 },
      other,
    );
    const report = (await f.call("GET", "/admin/community/reports", undefined, admin)).body.data
      .reports[0];
    assert.equal(
      (
        await f.call(
          "POST",
          `/admin/community/reports/${report.id}/decision`,
          { action: "hide_comment", note: "Review of reported comment text", expectedRevision: 1 },
          admin,
        )
      ).status,
      409,
    );
    assert.equal(
      (
        await f.call(
          "POST",
          `${base}/comments/${id}/moderate`,
          { action: "pin", note: "Useful announcement for everyone", expectedRevision: 2 },
          owner,
        )
      ).status,
      200,
    );
    for (let i = 0; i < 5; i++)
      assert.equal(
        (await f.call("POST", `${base}/comments`, { body: `Useful observation ${i}` }, other))
          .status,
        201,
      );
    assert.equal(
      (await f.call("POST", `${base}/comments`, { body: "Too many observations" }, other)).status,
      429,
    );
    await f.db.execute(
      sql`INSERT INTO discussion_comments(thread_id,author_id,body) SELECT t.id,'thread-owner@example.test','Earlier observation '||n FROM discussion_threads t CROSS JOIN generate_series(1,25) n WHERE kind='post' AND ref=${String(postId)}`,
    );
    const page = (await f.call("GET", base)).body.data;
    assert.equal(page.comments.length, 21);
    assert.equal(page.comments[0].pinned, true);
    assert.ok(page.nextBefore);
    const next = (await f.call("GET", `${base}?before=${page.nextBefore}`)).body.data;
    assert.ok(next.comments.length);
    assert.ok(
      next.comments.every(
        (c: { id: number }) => !page.comments.some((p: { id: number }) => p.id === c.id),
      ),
    );
  },
);

test(
  "mission managers, adopted issue boundaries, cross-thread replies and abuse rate limits",
  { timeout: 90000 },
  async (t) => {
    const f = await civicFixture(t),
      owner = await f.login("boundary-owner@example.test"),
      other = await f.login("boundary-other@example.test"),
      admin = await f.login("profile-admin@example.test");
    const org = (
      await f.call(
        "POST",
        "/organisations",
        {
          name: "Boundary community group",
          kind: "collective",
          summary: "A community for permission boundary tests",
          about: "Our community coordinates useful neighbourhood action together.",
          focus: "Gardens",
          city: "pune",
          neighbourhood: "Central",
          cover: "",
          website: "",
        },
        owner,
      )
    ).body.data.slug;
    const created = await f.call(
      "POST",
      "/missions",
      {
        organisation: org,
        title: "Community garden cleanup",
        summary: "Help clean and care for our shared community garden.",
        startsAt: new Date(Date.now() + 86400000).toISOString(),
        goal: 10,
        neighbourhood: "Central",
        address: "Main street garden",
        lat: 18.52,
        lng: 73.85,
        safety: "Wear gloves and stay with the group.",
        bring: "Gloves",
        photo: "",
      },
      owner,
    );
    assert.equal(created.status, 201, created.response.body);
    const base = `/discussions/mission/${created.body.data.slug}`;
    const first = await f.call(
      "POST",
      `${base}/comments`,
      { body: "A useful garden observation" },
      other,
    );
    assert.equal(first.status, 201);
    assert.equal(
      (
        await f.call(
          "POST",
          `${base}/comments/${first.body.data.id}/moderate`,
          { action: "pin", expectedRevision: 1, note: "Useful announcement from the organiser" },
          owner,
        )
      ).status,
      200,
    );
    await f.db.execute(
      sql`INSERT INTO issues(slug,title,summary,category,severity,status,neighbourhood,address,lat,lng,photo_url,reporter_name,reporter_id,city_slug,publication_status,org_id) SELECT 'adopted-boundary','A garden needing attention','The shared garden needs careful maintenance.','parks','medium','action_planned','Central','Main street',18.52,73.85,'','Neighbour','boundary-other@example.test','pune','published',id FROM organisations WHERE slug=${org}`,
    );
    assert.equal(
      (
        await f.call(
          "POST",
          "/discussions/issue/adopted-boundary/settings",
          { locked: true, expectedRevision: 1, note: "Adoption does not allow moderation" },
          owner,
        )
      ).status,
      403,
    );
    assert.equal(
      (
        await f.call(
          "POST",
          "/discussions/issue/adopted-boundary/comments",
          { body: "Cross thread reply attempt", parentId: first.body.data.id },
          owner,
        )
      ).status,
      404,
    );
    const longText = "道路の安全を確認しましょう。".repeat(100);
    const unicode = await f.call("POST", `${base}/comments`, { body: longText }, other);
    assert.equal(unicode.status, 201);
    assert.equal(
      (
        await f.call(
          "POST",
          "/community/reports",
          {
            kind: "comment",
            commentId: unicode.body.data.id,
            reason: "Please review this long Unicode observation",
          },
          owner,
        )
      ).status,
      201,
    );
    for (let i = 0; i < 4; i++) {
      const c = await f.call(
        "POST",
        `${base}/comments`,
        { body: `Another observation ${i}` },
        other,
      );
      assert.equal(c.status, 201);
      assert.equal(
        (
          await f.call(
            "POST",
            "/community/reports",
            {
              kind: "comment",
              commentId: c.body.data.id,
              reason: "Please review this observation carefully",
            },
            owner,
          )
        ).status,
        201,
      );
    }
    const extra = await f.call(
      "POST",
      `${base}/comments`,
      { body: "One more observation for the queue" },
      admin,
    );
    assert.equal(extra.status, 201);
    assert.equal(
      (
        await f.call(
          "POST",
          "/community/reports",
          {
            kind: "comment",
            commentId: extra.body.data.id,
            reason: "Excessive abuse report attempt",
          },
          owner,
        )
      ).status,
      429,
    );
    assert.equal(
      personalDetailsSchema.safeParse({
        bio: "",
        avatar: "",
        skills: [],
        languages: [],
        availability: "not_specified",
        visibility: "private",
        showCommunity: false,
        links: [
          {
            id: randomUUID(),
            platform: "website",
            label: "Private team",
            url: "https://example.test",
            published: true,
            audience: "members",
          },
        ],
      }).success,
      false,
    );
  },
);
