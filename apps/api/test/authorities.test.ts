import test from "node:test";
import assert from "node:assert/strict";
import { sql } from "drizzle-orm";
import { civicFixture } from "./helpers/fixture.ts";
const application = {
  subtype: "department",
  officialWebsite: "https://authority.example.test/registry",
  officialEmail: "review@authority.example.test",
  phone: "02012345678",
  services: "Maintain roads and public lighting in the approved service communities.",
  communities: ["pune"],
  categories: ["roads"],
  evidenceNote:
    "Private registry evidence and independent contact information for manual verification.",
};
test(
  "government applications, scope enforcement, assignments, evidence, independent review and reopening",
  { timeout: 90000 },
  async (t) => {
    const f = await civicFixture(t),
      owner = await f.login("authority-owner@example.test"),
      reporter = await f.login("authority-reporter@example.test"),
      reviewer = await f.login("authority-reviewer@example.test"),
      admin = await f.login("profile-admin@example.test");
    const create = await f.call(
      "POST",
      "/organisations",
      {
        name: "Public works authority",
        kind: "government",
        summary: "A public works department for roads",
        about: "Our department maintains roads and other public works in this community.",
        focus: "Roads",
        city: "pune",
        neighbourhood: "Central",
        cover: "",
        website: "",
      },
      owner,
    );
    assert.equal(create.status, 201, create.response.body);
    const slug = create.body.data.slug;
    await f.db.execute(
      sql`INSERT INTO issues(slug,title,summary,category,severity,status,neighbourhood,address,lat,lng,photo_url,reporter_name,reporter_id,city_slug,publication_status) VALUES('authority-road','A damaged public road','There is visible road damage at this intersection.','roads','medium','reported','Central','Main street',18.52,73.85,'','Neighbour','authority-reporter@example.test','pune','published'),('authority-waste','Waste in the street','Waste is blocking a busy neighbourhood footpath.','waste','medium','reported','Central','Main street',18.52,73.85,'','Neighbour','authority-reporter@example.test','pune','published')`,
    );
    const ownId = (await f.call("GET", "/me", undefined, owner)).body.data.user.profile.publicId;
    // Provenance cannot grant authority rights or prevent the normal review lifecycle.
    await f.db.execute(sql`UPDATE organisations SET demo=true WHERE slug=${slug}`);
    await f.db.execute(
      sql`UPDATE issues SET demo=true WHERE slug IN ('authority-road','authority-waste')`,
    );
    const assign = {
      issue: "authority-road",
      assignee: ownId,
      note: "Roads team will inspect this location",
      expectedRevision: 0,
    };
    assert.equal(
      (await f.call("POST", `/organisations/${slug}/authority/assign`, assign, owner)).status,
      409,
    );
    assert.equal(
      (await f.call("POST", `/issues/authority-road/adopt`, { organisation: slug }, owner)).status,
      409,
    );
    assert.equal(
      (
        await f.call(
          "POST",
          `/organisations/${slug}/authority`,
          { ...application, expectedRevision: 0 },
          reporter,
        )
      ).status,
      403,
    );
    assert.equal(
      (
        await f.call(
          "POST",
          `/organisations/${slug}/authority`,
          { ...application, expectedRevision: 0 },
          owner,
        )
      ).status,
      200,
    );
    assert.equal(
      (await f.call("GET", `/workspace/${slug}/authority`, undefined, reporter)).status,
      403,
    );
    assert.equal(
      (await f.call("GET", `/organisations/${slug}/authority`)).body.data.authority,
      null,
    );
    const queue = await f.call("GET", "/admin/authorities", undefined, admin);
    const a = queue.body.data.applications[0];
    assert.equal(
      (
        await f.call(
          "POST",
          `/admin/organisations/${slug}/review`,
          {
            decision: "verified",
            note: "Generic approval cannot grant authority access",
            expectedRevision: a.review_revision,
          },
          admin,
        )
      ).status,
      409,
    );
    const decision = {
      decision: "approved",
      note: "Identity and service scope independently verified",
      expectedRevision: a.revision,
      expectedIdentityRevision: a.review_revision,
    };
    assert.equal(
      (await f.call("POST", `/admin/authorities/${slug}/review`, decision, admin)).status,
      200,
    );
    assert.equal(
      (await f.call("POST", `/admin/authorities/${slug}/review`, decision, admin)).status,
      409,
    );
    const publicAuthority = await f.call("GET", `/organisations/${slug}/authority`);
    assert.ok(publicAuthority.body.data.authority);
    assert.ok(!JSON.stringify(publicAuthority.body).includes("Private registry"));
    assert.ok(!JSON.stringify(publicAuthority.body).includes("review@authority"));
    assert.equal(
      (
        await f.call(
          "POST",
          `/organisations/${slug}/authority/assign`,
          { ...assign, issue: "authority-waste" },
          owner,
        )
      ).status,
      403,
    );
    assert.equal(
      (await f.call("POST", `/organisations/${slug}/authority/assign`, assign, owner)).status,
      200,
    );
    assert.equal(
      (await f.call("POST", `/organisations/${slug}/authority/assign`, assign, owner)).status,
      409,
    );
    const eligible = (
      await f.call("GET", `/workspace/${slug}/authority/reports?mode=eligible`, undefined, owner)
    ).body.data.reports;
    assert.equal(eligible.length, 0);
    const actionPath = "/issues/authority-road/authority";
    assert.equal(
      (
        await f.call(
          "POST",
          actionPath,
          { action: "progress", note: "Inspecting the damaged surface", expectedRevision: 1 },
          reporter,
        )
      ).status,
      403,
    );
    assert.equal(
      (
        await f.call(
          "POST",
          actionPath,
          { action: "progress", note: "Inspecting the damaged surface", expectedRevision: 1 },
          owner,
        )
      ).status,
      200,
    );
    const foreign = await f.uploadImage(reporter);
    assert.equal(
      (
        await f.call(
          "POST",
          actionPath,
          {
            action: "completion",
            note: "Road surface repaired and checked",
            photo: foreign,
            expectedRevision: 2,
          },
          owner,
        )
      ).status,
      400,
    );
    const photo = await f.uploadImage(owner);
    assert.equal(
      (
        await f.call(
          "POST",
          actionPath,
          {
            action: "completion",
            note: "Road surface repaired and checked",
            photo,
            expectedRevision: 2,
          },
          owner,
        )
      ).status,
      200,
    );
    const handling = (await f.call("GET", actionPath)).body.data.handling;
    assert.equal(handling.status, "resolution_submitted");
    assert.equal(handling.updates[0].photo_key, photo);
    assert.ok(!JSON.stringify(handling).includes("@example.test"));
    assert.equal((await f.app.inject({ method: "GET", url: `/media/${photo}` })).statusCode, 200);
    assert.equal(
      (
        await f.call(
          "POST",
          actionPath,
          { action: "verify", note: "I checked the repair at this location", expectedRevision: 3 },
          owner,
        )
      ).status,
      403,
    );
    assert.equal(
      (
        await f.call(
          "POST",
          actionPath,
          { action: "verify", note: "I checked the repair at this location", expectedRevision: 3 },
          reporter,
        )
      ).status,
      403,
    );
    assert.equal(
      (
        await f.call(
          "POST",
          "/issues/authority-road/verify",
          { note: "Generic verifier must not bypass authority checks" },
          reviewer,
        )
      ).status,
      409,
    );
    assert.equal(
      (
        await f.call(
          "POST",
          actionPath,
          {
            action: "verify",
            note: "I independently checked the completed repair",
            expectedRevision: 3,
          },
          reviewer,
        )
      ).status,
      200,
    );
    assert.equal(
      (
        await f.call(
          "POST",
          `/organisations/${slug}/authority/assign`,
          {
            issue: "authority-road",
            assignee: ownId,
            note: "Closed authority work cannot be reassigned",
            expectedRevision: 4,
          },
          owner,
        )
      ).status,
      409,
    );
    assert.equal(
      (
        await f.call(
          "POST",
          actionPath,
          { action: "reopen", note: "The repaired section has broken again", expectedRevision: 4 },
          reporter,
        )
      ).status,
      200,
    );
    assert.equal((await f.call("GET", actionPath)).body.data.handling.status, "reopened");
    assert.equal(
      (
        await f.call(
          "POST",
          `/organisations/${slug}/authority`,
          { ...application, categories: ["waste"], expectedRevision: 2 },
          owner,
        )
      ).status,
      409,
    );
    assert.equal(
      (await f.editOrganisation(slug, { name: "Renamed public works authority" }, owner)).status,
      200,
    );
    assert.equal(
      (
        await f.call(
          "POST",
          actionPath,
          { action: "progress", note: "A new inspection has been scheduled", expectedRevision: 5 },
          owner,
        )
      ).status,
      409,
    );
    assert.equal(
      (await f.call("GET", `/organisations/${slug}/authority`)).body.data.authority,
      null,
    );
    await f.db.execute(
      sql`UPDATE issues SET publication_status='review' WHERE slug='authority-road'`,
    );
    assert.equal((await f.call("GET", actionPath)).status, 404);
    assert.equal((await f.app.inject({ method: "GET", url: `/media/${photo}` })).statusCode, 404);
  },
);

test(
  "authority staff see only assigned work and never private application evidence",
  { timeout: 90000 },
  async (t) => {
    const f = await civicFixture(t),
      owner = await f.login("staff-owner@example.test"),
      staff = await f.login("staff-member@example.test"),
      outsider = await f.login("staff-outsider@example.test"),
      admin = await f.login("profile-admin@example.test");
    const org = (
      await f.call(
        "POST",
        "/organisations",
        {
          name: "Staff test department",
          kind: "government",
          summary: "A department for staff assignment tests",
          about: "This department supports road maintenance in the community.",
          focus: "Roads",
          city: "pune",
          neighbourhood: "Central",
          cover: "",
          website: "",
        },
        owner,
      )
    ).body.data.slug;
    await f.call(
      "POST",
      `/organisations/${org}/members`,
      { email: "staff-member@example.test", role: "member" },
      owner,
    );
    await f.call(
      "POST",
      `/organisations/${org}/authority`,
      { ...application, expectedRevision: 0 },
      owner,
    );
    const a = (await f.call("GET", "/admin/authorities", undefined, admin)).body.data
      .applications[0];
    await f.call(
      "POST",
      `/admin/authorities/${org}/review`,
      {
        decision: "approved",
        note: "Reviewed identity and service scope evidence",
        expectedRevision: a.revision,
        expectedIdentityRevision: a.review_revision,
      },
      admin,
    );
    const privateData = (await f.call("GET", `/workspace/${org}/authority`, undefined, staff)).body
      .data;
    assert.equal(privateData.manager, false);
    assert.equal(privateData.team.length, 0);
    assert.ok(!JSON.stringify(privateData).includes("Private registry"));
    assert.ok(!JSON.stringify(privateData).includes("official_email"));
    assert.equal(
      (
        await f.call(
          "POST",
          `/organisations/${org}/authority`,
          { ...application, expectedRevision: 2 },
          staff,
        )
      ).status,
      403,
    );
    assert.equal(
      (await f.call("GET", `/workspace/${org}/authority/reports`, undefined, outsider)).status,
      403,
    );
    await f.db.execute(
      sql`INSERT INTO issues(slug,title,summary,category,severity,status,neighbourhood,address,lat,lng,photo_url,reporter_name,city_slug,publication_status) VALUES('staff-road','A damaged road for staff','There is visible road damage at this location.','roads','medium','reported','Central','Main street',18.52,73.85,'','Neighbour','pune','published')`,
    );
    const staffId = (await f.call("GET", "/me", undefined, staff)).body.data.user.profile.publicId;
    assert.equal(
      (
        await f.call(
          "POST",
          `/organisations/${org}/authority/assign`,
          {
            issue: "staff-road",
            assignee: staffId,
            note: "Assign inspection to roads staff",
            expectedRevision: 0,
          },
          owner,
        )
      ).status,
      200,
    );
    assert.equal(
      (await f.call("GET", `/workspace/${org}/authority/reports`, undefined, staff)).body.data
        .reports.length,
      1,
    );
    assert.equal(
      (
        await f.call(
          "POST",
          "/issues/staff-road/authority",
          { action: "progress", note: "Our staff are inspecting this road", expectedRevision: 1 },
          staff,
        )
      ).status,
      200,
    );
    assert.equal(
      (
        await f.call(
          "POST",
          `/organisations/${org}/authority/assign`,
          {
            issue: "staff-road",
            assignee: staffId,
            note: "Staff may not assign responsibility",
            expectedRevision: 2,
          },
          staff,
        )
      ).status,
      403,
    );
    assert.equal(
      (
        await f.call(
          "POST",
          `/admin/authorities/${org}/suspend`,
          {
            note: "Identity review requires suspension of handling",
            expectedRevision: 2,
            expectedIdentityRevision: 2,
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
          "/issues/staff-road/authority",
          {
            action: "progress",
            note: "A suspended department cannot update work",
            expectedRevision: 2,
          },
          staff,
        )
      ).status,
      409,
    );
  },
);
