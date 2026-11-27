import test from "node:test";
import assert from "node:assert/strict";
import { sql, type SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { civicFixture } from "./helpers/fixture.ts";

test(
  "authority scope reads remain coherent during resubmission and independent NGO closure permits staff reassignment",
  { timeout: 90000 },
  async (t) => {
    const f = await civicFixture(t),
      owner = await f.login("authority-regression-owner@example.test"),
      admin = await f.login("profile-admin@example.test"),
      independent = await f.login("authority-regression-independent@example.test");
    const base = {
      summary: "An organisation for isolated regression tests",
      about: "A synthetic organisation for independent civic workflow regressions.",
      focus: "Parks",
      city: "pune",
      neighbourhood: "Central",
      cover: "",
      website: "",
    };
    async function register(name: string, kind: string) {
      const result = await f.call("POST", "/organisations", { ...base, name, kind }, owner);
      assert.equal(result.status, 201, result.response.body);
      return result.body.data.slug as string;
    }
    const organisation = await register("Regression garden collective", "collective"),
      authority = await register("Regression public authority", "government");
    const proposal = {
      subtype: "department",
      officialWebsite: "https://authority.example.test/registry",
      officialEmail: "review@authority.example.test",
      phone: "02012345678",
      services: "Maintain public gardens in the approved service communities.",
      communities: ["pune"],
      categories: ["parks"],
      evidenceNote: "Private synthetic identity and jurisdiction evidence for this review.",
    };
    assert.equal(
      (
        await f.call(
          "POST",
          `/organisations/${authority}/authority`,
          { ...proposal, expectedRevision: 0 },
          owner,
        )
      ).status,
      200,
    );
    const application = (await f.call("GET", "/admin/authorities", undefined, admin)).body.data
      .applications[0];
    assert.equal(
      (
        await f.call(
          "POST",
          `/admin/authorities/${authority}/review`,
          {
            decision: "approved",
            note: "Identity and service scope were independently checked",
            expectedRevision: application.revision,
            expectedIdentityRevision: application.review_revision,
          },
          admin,
        )
      ).status,
      200,
    );
    await f.db.execute(
      sql`INSERT INTO issues(slug,title,summary,category,severity,status,neighbourhood,address,lat,lng,photo_url,reporter_name,city_slug,publication_status) VALUES('independent-workflows','Public garden needs attention','A public garden needs careful community maintenance.','parks','medium','reported','Central','Main street garden',18.52,73.85,'','Neighbour','pune','published')`,
    );
    const ownerRef = (await f.call("GET", "/me", undefined, owner)).body.data.user.profile.publicId;
    assert.equal(
      (
        await f.call(
          "POST",
          `/organisations/${authority}/authority/assign`,
          {
            issue: "independent-workflows",
            assignee: ownerRef,
            expectedRevision: 0,
            note: "Assign public spaces inspection to staff",
          },
          owner,
        )
      ).status,
      200,
    );
    assert.equal(
      (await f.call("POST", "/issues/independent-workflows/adopt", { organisation }, owner)).status,
      200,
    );
    const photo = await f.uploadImage(owner);
    assert.equal(
      (
        await f.call(
          "POST",
          "/issues/independent-workflows/completion",
          { organisation, photo, note: "Community volunteers completed the garden cleanup." },
          owner,
        )
      ).status,
      200,
    );
    assert.equal(
      (
        await f.call(
          "POST",
          "/issues/independent-workflows/verify",
          { note: "I independently checked the completed community cleanup." },
          independent,
        )
      ).status,
      200,
    );
    assert.equal(
      (
        await f.call(
          "POST",
          `/organisations/${authority}/members`,
          { email: "profile-admin@example.test", role: "member" },
          owner,
        )
      ).status,
      200,
    );
    const staffRef = (await f.call("GET", "/me", undefined, admin)).body.data.user.profile.publicId;
    const reassignment = await f.call(
      "POST",
      `/organisations/${authority}/authority/assign`,
      {
        issue: "independent-workflows",
        assignee: staffRef,
        expectedRevision: 1,
        note: "Reassign the still-open authority inspection",
      },
      owner,
    );
    assert.equal(reassignment.status, 200, reassignment.response.body);
    const assigned = (
      await f.call("GET", `/workspace/${authority}/authority/reports`, undefined, owner)
    ).body.data.reports[0];
    assert.equal(assigned.status, "assigned");
    assert.equal(assigned.assignee_ref, staffRef);
    assert.equal(
      (await f.call("GET", "/issues/independent-workflows")).body.data.issue.status,
      "verified_resolved",
    );
    // A different authority cannot create a fresh assignment on the resolved issue.
    const second = await register("Another regression authority", "government");
    assert.equal(
      (
        await f.call(
          "POST",
          `/organisations/${second}/authority`,
          { ...proposal, expectedRevision: 0 },
          owner,
        )
      ).status,
      200,
    );
    const secondRequest = (
      await f.call("GET", "/admin/authorities", undefined, admin)
    ).body.data.applications.find((a: { slug: string }) => a.slug === second);
    assert.equal(
      (
        await f.call(
          "POST",
          `/admin/authorities/${second}/review`,
          {
            decision: "approved",
            note: "Independent identity and scope review complete",
            expectedRevision: secondRequest.revision,
            expectedIdentityRevision: secondRequest.review_revision,
          },
          admin,
        )
      ).status,
      200,
    );
    assert.equal(
      (
        await f.call(
          "POST",
          `/organisations/${second}/authority/assign`,
          {
            issue: "independent-workflows",
            assignee: ownerRef,
            expectedRevision: 0,
            note: "Attempt to take over an existing authority assignment",
          },
          owner,
        )
      ).status,
      409,
    );

    await f.db.execute(
      sql`INSERT INTO issues(slug,title,summary,category,severity,status,neighbourhood,address,lat,lng,photo_url,reporter_name,city_slug,publication_status) VALUES('already-resolved','An already resolved garden','This community work has already been independently resolved.','parks','medium','verified_resolved','Central','Main street garden',18.52,73.85,'','Neighbour','pune','published')`,
    );
    assert.equal(
      (
        await f.call(
          "POST",
          `/organisations/${second}/authority/assign`,
          {
            issue: "already-resolved",
            assignee: ownerRef,
            expectedRevision: 0,
            note: "A new assignment cannot reopen a resolved issue",
          },
          owner,
        )
      ).status,
      409,
    );
    const approved = await f.call("GET", `/organisations/${authority}/authority`);
    assert.equal(approved.body.data.status, "approved");
    assert.equal(approved.body.data.authority.services, proposal.services);
    assert.equal((await f.call("GET", "/organisations/unknown-authority/authority")).status, 404);
    const original = f.db.execute.bind(f.db),
      dialect = new PgDialect();
    let interleaved = false;
    // Force the precise boundary that previously exposed proposed scope with an approved label.
    const mock = t.mock.method(f.db, "execute", async (statement: SQL) => {
      const query = dialect.sqlToQuery(statement).sql;
      if (
        !interleaved &&
        query.includes("subtype") &&
        query.includes("services") &&
        !query.includes("evidence_note")
      ) {
        interleaved = true;
        const submitted = await f.call(
          "POST",
          `/organisations/${authority}/authority`,
          {
            ...proposal,
            communities: ["pune", "mumbai"],
            services: "UNAPPROVED replacement scope awaiting independent review.",
            expectedRevision: 2,
          },
          owner,
        );
        assert.equal(submitted.status, 200, submitted.response.body);
      }
      return original(statement);
    });
    let during;
    try {
      during = await f.call("GET", `/organisations/${authority}/authority`);
    } finally {
      mock.mock.restore();
    }
    assert.equal(interleaved, true);
    assert.equal(during.status, 200, during.response.body);
    assert.deepEqual(during.body.data, { authority: null, status: "not_approved" });
    assert.ok(!JSON.stringify(during.body).includes("UNAPPROVED"));
  },
);
