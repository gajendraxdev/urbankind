import test from "node:test";
import assert from "node:assert/strict";
import { sql } from "drizzle-orm";
import { civicFixture } from "./helpers/fixture.ts";
import { inviteMember } from "./helpers/membership.ts";
import { localSmtp } from "./helpers/local-smtp.ts";

test(
  "organisation membership consent, permissions, decisions and notifications",
  { timeout: 90000 },
  async (t) => {
    const f = await civicFixture(t);
    const owner = await f.login("membership-owner@example.test"),
      manager = await f.login("membership-manager@example.test"),
      member = await f.login("membership-member@example.test"),
      other = await f.login("membership-other@example.test"),
      admin = await f.login("profile-admin@example.test");
    const created = await f.call(
      "POST",
      "/organisations",
      {
        name: "Membership collective",
        kind: "collective",
        summary: "Neighbours improving shared public spaces.",
        about: "A disposable organisation for membership consent tests.",
        focus: "Public spaces",
        city: "pune",
        neighbourhood: "Central",
        website: "",
        cover: "",
      },
      owner,
    );
    assert.equal(created.status, 201, created.response.body);
    const slug = created.body.data.slug,
      base = `/organisations/${slug}`;
    await inviteMember(f.call, slug, "membership-manager@example.test", "admin", owner, manager);
    await inviteMember(f.call, slug, "membership-member@example.test", "member", owner, member);
    const invite = (email: string, role = "member", cookie = owner) =>
      f.call("POST", `${base}/invitations`, { email, role }, cookie);
    const answer = (id: string, action: string, cookie?: string) =>
      f.call("POST", `/organisation-invitations/${id}/respond`, { action }, cookie);
    const apply = (
      cookie: string,
      body: unknown = { message: "I can help with community projects." },
    ) => f.call("POST", `${base}/join-requests`, body, cookie);
    const decide = (id: string, action: string, cookie: string) =>
      f.call("POST", `${base}/join-requests/${id}/respond`, { action }, cookie);
    const rows = async (statement: ReturnType<typeof sql>) =>
      Array.from(await f.db.execute(statement));

    await t.test(
      "only owner can invite or view pending team decisions; no platform admin override",
      async () => {
        assert.equal((await f.call("GET", "/memberships")).status, 401);
        assert.equal((await invite("new@example.test", "owner")).status, 400);
        for (const cookie of [manager, member, other, admin]) {
          assert.equal((await invite("new@example.test", "member", cookie)).status, 403);
          assert.equal(
            (await f.call("GET", `/workspace/${slug}/membership`, undefined, cookie)).status,
            403,
          );
        }
        assert.equal((await f.call("GET", `${base}/membership`)).status, 401);
        assert.equal((await invite("membership-member@example.test")).status, 409);
        assert.equal(
          (
            await f.call(
              "POST",
              `${base}/members`,
              { email: "new@example.test", role: "admin" },
              owner,
            )
          ).status,
          400,
        );
      },
    );
    await t.test(
      "unregistered invited email gains no access until its verified account accepts",
      async () => {
        const invited = await invite("  New-Recipient@Example.test  ", "admin");
        assert.equal(invited.status, 201, invited.response.body);
        const id = invited.body.data.id;
        assert.equal((await invite("new-recipient@example.test")).status, 409);
        assert.equal((await answer(id, "accept")).status, 401);
        assert.equal((await answer(id, "accept", other)).status, 404);
        const recipient = await f.login("new-recipient@example.test");
        assert.equal(
          (await f.call("GET", `/workspace/${slug}/team`, undefined, recipient)).status,
          403,
        );
        const inbox = await f.call("GET", "/memberships", undefined, recipient);
        assert.match(inbox.response.headers["cache-control"] as string, /private/);
        assert.equal(inbox.body.data.invitations[0].id, id);
        assert.equal((await apply(recipient)).status, 409);
        const before = (await rows(sql`SELECT count(*)::int AS n FROM notifications`))[0].n;
        assert.equal((await answer(id, "accept", recipient)).status, 200);
        assert.equal((await answer(id, "accept", recipient)).status, 200);
        assert.equal((await answer(id, "decline", recipient)).status, 409);
        assert.equal(
          (await rows(sql`SELECT count(*)::int AS n FROM notifications`))[0].n,
          Number(before) + 1,
        );
        assert.equal(
          (await f.call("GET", "/me", undefined, recipient)).body.data.user.organisations[0].role,
          "admin",
        );
        assert.equal(
          (await f.call("GET", `/workspace/${slug}/team`, undefined, recipient)).status,
          200,
        );
        const notice = (
          await rows(
            sql`SELECT n.id,d.invitation_id FROM notifications n JOIN notification_deliveries d ON d.notification_id=n.id WHERE n.user_id='new-recipient@example.test'`,
          )
        )[0];
        assert.equal(notice.invitation_id, id);
        const outsiders = await f.call("GET", "/memberships", undefined, other);
        assert.equal(JSON.stringify(outsiders.body).includes("new-recipient@example.test"), false);
      },
    );
    await t.test(
      "requests cannot choose roles and only the owner may approve or decline",
      async () => {
        assert.equal((await apply(other, { message: "Hello", role: "admin" })).status, 400);
        const requested = await apply(other);
        assert.equal(requested.status, 201, requested.response.body);
        const id = requested.body.data.id;
        assert.equal((await apply(other)).status, 409);
        assert.equal(
          (await f.call("GET", `/workspace/${slug}/team`, undefined, other)).status,
          403,
        );
        for (const cookie of [manager, member, other, admin])
          assert.equal((await decide(id, "approve", cookie)).status, 403);
        assert.equal((await decide(id, "withdraw", member)).status, 404);
        const ownerInbox = (await f.call("GET", `/workspace/${slug}/membership`, undefined, owner))
          .body.data;
        assert.equal(ownerInbox.requests[0].id, id);
        assert.ok(ownerInbox.requests[0].name);
        assert.equal("user_id" in ownerInbox.requests[0], false);
        const decisions = await Promise.all([
          decide(id, "approve", owner),
          decide(id, "approve", owner),
        ]);
        assert.deepEqual(
          decisions.map((r) => r.status),
          [200, 200],
        );
        assert.equal((await decide(id, "decline", owner)).status, 409);
        assert.equal(
          (await f.call("GET", "/me", undefined, other)).body.data.user.organisations[0].role,
          "member",
        );
        assert.equal(
          (
            await rows(
              sql`SELECT count(*)::int AS n FROM notifications WHERE user_id='membership-other@example.test' AND title LIKE '%was approved.%'`,
            )
          )[0].n,
          1,
        );
        assert.equal((await apply(other)).status, 409);
      },
    );
    await t.test("existing member role changes require current owner and revision", async () => {
      const team = (await f.call("GET", `/workspace/${slug}/team`, undefined, owner)).body.data;
      const target = team.members.find((m: { role: string }) => m.role === "member");
      const body = { member: target.id, role: "admin", expectedRevision: team.revision };
      for (const cookie of [manager, member, other, admin])
        assert.equal((await f.call("POST", `${base}/members`, body, cookie)).status, 403);
      assert.equal((await f.call("POST", `${base}/members`, body, owner)).status, 200);
      assert.equal(
        (await f.call("POST", `${base}/members`, { ...body, role: "member" }, owner)).status,
        409,
      );
      const next = (await f.call("GET", `/workspace/${slug}/team`, undefined, owner)).body.data;
      assert.equal(
        (
          await f.call(
            "POST",
            `${base}/members`,
            {
              ...body,
              member: team.members.find((m: { role: string }) => m.role === "owner").id,
              expectedRevision: next.revision,
            },
            owner,
          )
        ).status,
        409,
      );
    });
    await t.test("applicants can withdraw; decline grants no membership", async () => {
      const applicant = await f.login("withdraw-request@example.test");
      let request = await apply(applicant),
        id = request.body.data.id;
      assert.equal((await decide(id, "withdraw", applicant)).status, 200);
      assert.equal((await decide(id, "withdraw", applicant)).status, 200);
      assert.equal((await decide(id, "approve", owner)).status, 409);
      request = await apply(applicant);
      id = request.body.data.id;
      assert.equal((await decide(id, "decline", owner)).status, 200);
      assert.equal((await decide(id, "decline", owner)).status, 200);
      assert.equal(
        (await f.call("GET", `/workspace/${slug}/team`, undefined, applicant)).status,
        403,
      );
      assert.equal((await apply(applicant, { message: "x".repeat(501) })).status, 400);
    });
    await t.test("declined, cancelled and expired invitations cannot grant access", async () => {
      const recipient = await f.login("invitation-states@example.test");
      const first = (await invite("invitation-states@example.test")).body.data.id;
      assert.equal((await answer(first, "decline", recipient)).status, 200);
      assert.equal((await answer(first, "accept", recipient)).status, 409);
      const second = (await invite("invitation-states@example.test")).body.data.id;
      assert.equal(
        (await f.call("POST", `${base}/invitations/${second}/revoke`, {}, manager)).status,
        403,
      );
      assert.equal(
        (await f.call("POST", `${base}/invitations/${second}/revoke`, {}, owner)).status,
        200,
      );
      assert.equal((await answer(second, "accept", recipient)).status, 409);
      const third = (await invite("invitation-states@example.test")).body.data.id;
      await f.db.execute(
        sql`UPDATE organisation_invitations SET expires_at=now()-interval '1 second' WHERE id=${third}`,
      );
      assert.equal((await answer(third, "accept", recipient)).status, 409);
      assert.equal(
        (await f.call("GET", "/memberships", undefined, recipient)).body.data.invitations.find(
          (i: { id: string }) => i.id === third,
        ).status,
        "expired",
      );
      assert.equal((await invite("invitation-states@example.test")).status, 201);
      assert.equal(
        (await f.call("GET", `/workspace/${slug}/team`, undefined, recipient)).status,
        403,
      );
    });
    await t.test("the two consent paths reconcile without granting a higher role", async () => {
      const recipient = await f.login("cross-path@example.test");
      const req = (await apply(recipient)).body.data.id;
      const invitation = (await invite("cross-path@example.test", "admin")).body.data.id;
      assert.equal((await decide(req, "approve", owner)).status, 200);
      assert.equal((await answer(invitation, "accept", recipient)).status, 409);
      assert.equal(
        (await f.call("GET", "/me", undefined, recipient)).body.data.user.organisations[0].role,
        "member",
      );
      const another = await f.login("cross-accept@example.test");
      const req2 = (await apply(another)).body.data.id;
      const inv2 = (await invite("cross-accept@example.test", "admin")).body.data.id;
      assert.equal((await answer(inv2, "accept", another)).status, 200);
      assert.equal((await decide(req2, "decline", owner)).status, 409);
      assert.equal(
        (
          await rows(sql`SELECT status,decided_by FROM organisation_join_requests WHERE id=${req2}`)
        )[0].status,
        "approved",
      );
      assert.equal(
        (await f.call("GET", "/me", undefined, another)).body.data.user.organisations[0].role,
        "admin",
      );
    });
    await t.test("ownership is checked again after transfer", async () => {
      const team = (await f.call("GET", `/workspace/${slug}/team`, undefined, owner)).body.data;
      const managerId = (await f.call("GET", "/me", undefined, manager)).body.data.user.profile
        .publicId;
      assert.equal(
        (
          await f.call(
            "POST",
            `${base}/team`,
            { action: "transfer", member: managerId, expectedRevision: team.revision },
            owner,
          )
        ).status,
        200,
      );
      assert.equal((await invite("former-owner-denied@example.test")).status, 403);
      assert.equal((await invite("new-owner-allowed@example.test", "member", manager)).status, 201);
    });
    await t.test("an old accepted invitation cannot restore removed access", async () => {
      // The previous test transferred this organisation to the manager.
      const cookie = await f.login("removed-invite@example.test");
      const invitation = await invite("removed-invite@example.test", "member", manager);
      const id = invitation.body.data.id;
      assert.equal(invitation.status, 201, invitation.response.body);
      assert.equal((await answer(id, "accept", cookie)).status, 200);
      const team = (await f.call("GET", `/workspace/${slug}/team`, undefined, manager)).body.data;
      const publicId = (await f.call("GET", "/me", undefined, cookie)).body.data.user.profile
        .publicId;
      assert.equal(
        (
          await f.call(
            "POST",
            `${base}/team`,
            { action: "remove", member: publicId, expectedRevision: team.revision },
            manager,
          )
        ).status,
        200,
      );
      assert.equal((await answer(id, "accept", cookie)).status, 200);
      assert.equal((await f.call("GET", `/workspace/${slug}/team`, undefined, cookie)).status, 403);
    });
  },
);

test(
  "invitation outbox delivers to new recipients and suppresses cancelled invitations",
  { timeout: 45000 },
  async (t) => {
    const f = await civicFixture(t),
      owner = await f.login("email-inviter@example.test");
    await f.login("opt-out-invite@example.test");
    await f.login("late-opt-out@example.test");
    await f.db.execute(
      sql`UPDATE profiles SET notification_emails=false WHERE user_id='opt-out-invite@example.test'`,
    );
    const org = await f.call(
      "POST",
      "/organisations",
      {
        name: "Mail collective",
        kind: "collective",
        summary: "Neighbours improving shared public spaces.",
        about: "An isolated test group for invitation email delivery.",
        focus: "Public spaces",
        city: "pune",
        neighbourhood: "Central",
        website: "",
        cover: "",
      },
      owner,
    );
    const slug = org.body.data.slug,
      base = `/organisations/${slug}`;
    const invited = await f.call(
      "POST",
      `${base}/invitations`,
      { email: "not-registered@example.test", role: "member" },
      owner,
    );
    assert.equal(invited.status, 201, invited.response.body);
    const cancelled = await f.call(
      "POST",
      `${base}/invitations`,
      { email: "cancel-mail@example.test", role: "member" },
      owner,
    );
    assert.equal(
      (await f.call("POST", `${base}/invitations/${cancelled.body.data.id}/revoke`, {}, owner))
        .status,
      200,
    );
    assert.equal(
      (
        await f.call(
          "POST",
          `${base}/invitations`,
          { email: "opt-out-invite@example.test", role: "member" },
          owner,
        )
      ).status,
      201,
    );
    assert.equal(
      (
        await f.call(
          "POST",
          `${base}/invitations`,
          { email: "late-opt-out@example.test", role: "member" },
          owner,
        )
      ).status,
      201,
    );
    await f.db.execute(
      sql`UPDATE profiles SET notification_emails=false WHERE user_id='late-opt-out@example.test'`,
    );
    const { config } = await import("../src/config.ts");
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
    const { processNextNotification } = await import("../src/services/notification-delivery.ts");
    for (let i = 0; i < 5 && (await processNextNotification(f.db)); i++) {
      /* drain this fixture only */
    }
    assert.equal(smtp.messages.length, 1);
    assert.match(smtp.messages[0], /not-registered@example.test/);
    assert.match(smtp.messages[0], /\/you\/memberships/);
    assert.equal(smtp.messages[0].includes("invitation_id"), false);
    const states = Array.from(
      await f.db.execute(
        sql`SELECT n.user_id,d.status FROM notifications n JOIN notification_deliveries d ON d.notification_id=n.id WHERE n.kind='organisation_invitation' ORDER BY n.id`,
      ),
    );
    assert.deepEqual(
      states.map((r) => r.status),
      ["sent", "skipped", "skipped"],
    );
    assert.equal(
      Array.from(
        await f.db.execute(
          sql`SELECT n.id FROM notifications n JOIN notification_deliveries d ON d.notification_id=n.id WHERE n.user_id='opt-out-invite@example.test'`,
        ),
      ).length,
      0,
    );
  },
);

test("membership creation limits bound invitation email and repeated applications", async (t) => {
  const f = await civicFixture(t),
    owner = await f.login("limit-owner@example.test"),
    applicant = await f.login("limit-applicant@example.test");
  const created = await f.call(
    "POST",
    "/organisations",
    {
      name: "Limits collective",
      kind: "collective",
      summary: "Neighbours improving shared public spaces.",
      about: "A disposable group for membership creation limit tests.",
      focus: "Public spaces",
      city: "pune",
      neighbourhood: "Central",
      website: "",
      cover: "",
    },
    owner,
  );
  const slug = created.body.data.slug;
  // Only this test's isolated schema: model recent activity without sending mail.
  await f.db.execute(
    sql`INSERT INTO organisation_invitations(org_id,email,role,created_by,status) SELECT id,'limit-'||n||'@example.test','member',owner_id,'declined' FROM organisations CROSS JOIN generate_series(1,30) n WHERE slug=${slug}`,
  );
  assert.equal(
    (
      await f.call(
        "POST",
        `/organisations/${slug}/invitations`,
        { email: "limited@example.test", role: "member" },
        owner,
      )
    ).status,
    429,
  );
  await f.db.execute(
    sql`INSERT INTO organisation_join_requests(org_id,user_id,status) SELECT id,'limit-applicant@example.test','withdrawn' FROM organisations CROSS JOIN generate_series(1,10) WHERE slug=${slug}`,
  );
  assert.equal(
    (await f.call("POST", `/organisations/${slug}/join-requests`, {}, applicant)).status,
    429,
  );
  assert.equal(
    Array.from(
      await f.db.execute(
        sql`SELECT id FROM notifications WHERE kind IN ('organisation_membership','organisation_invitation')`,
      ),
    ).length,
    0,
  );
});
