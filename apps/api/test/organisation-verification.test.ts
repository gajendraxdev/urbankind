import test from "node:test";
import assert from "node:assert/strict";
import { civicFixture } from "./helpers/fixture.ts";
import { inviteMember } from "./helpers/membership.ts";

test(
  "verification details stay private and review responses support safe resubmission",
  { timeout: 45000 },
  async (t) => {
    const f = await civicFixture(t),
      owner = await f.login("verification-owner@example.test"),
      manager = await f.login("verification-manager@example.test"),
      member = await f.login("verification-member@example.test"),
      other = await f.login("verification-other@example.test"),
      admin = await f.login("profile-admin@example.test");
    const created = await f.call(
      "POST",
      "/organisations",
      {
        name: "Verification collective",
        kind: "collective",
        summary: "Neighbours caring for shared community gardens.",
        about: "An isolated collective for testing identity verification review.",
        focus: "Community gardens",
        city: "pune",
        neighbourhood: "Central",
        website: "",
        cover: "",
      },
      owner,
    );
    assert.equal(created.status, 201, created.response.body);
    const slug = created.body.data.slug,
      path = `/workspace/${slug}/verification`,
      submit = `/organisations/${slug}/verification`;
    await inviteMember(f.call, slug, "verification-manager@example.test", "admin", owner, manager);
    await inviteMember(f.call, slug, "verification-member@example.test", "member", owner, member);
    assert.equal((await f.call("GET", path)).status, 401);
    for (const cookie of [member, other, admin])
      assert.equal((await f.call("GET", path, undefined, cookie)).status, 403);
    const first = await f.call("GET", path, undefined, manager);
    assert.equal(first.status, 200);
    assert.match(String(first.response.headers["cache-control"]), /private/);
    assert.deepEqual(first.body.data, {
      status: "unverified",
      verified: false,
      revision: 0,
      registrationNumber: "",
      evidenceNote: "",
      reviewNote: "",
    });
    const evidence =
      "Private registry reference: https://registry.example.test/organisation/1234 and registration details.";
    const body = { registrationNumber: "REG-1234", note: evidence, expectedRevision: 0 };
    assert.equal((await f.call("POST", submit, body, member)).status, 403);
    assert.equal((await f.call("POST", submit, { ...body, note: "too short" }, owner)).status, 400);
    assert.equal((await f.call("POST", submit, body, manager)).status, 200);
    const pending = (await f.call("GET", path, undefined, owner)).body.data;
    assert.equal(pending.status, "pending");
    assert.equal(pending.evidenceNote, evidence);
    assert.equal(pending.reviewNote, "");
    assert.equal((await f.call("POST", submit, body, owner)).status, 409);
    const publicOrg = await f.call("GET", `/organisations/${slug}`);
    assert.equal(JSON.stringify(publicOrg.body).includes(evidence), false);
    assert.equal(JSON.stringify(publicOrg.body).includes("REG-1234"), false);
    const feedback =
      "The registry link did not match the organisation name. Please provide a matching record.";
    assert.equal(
      (
        await f.call(
          "POST",
          `/admin/organisations/${slug}/review`,
          { decision: "rejected", note: feedback, expectedRevision: pending.revision },
          admin,
        )
      ).status,
      200,
    );
    const rejected = (await f.call("GET", path, undefined, owner)).body.data;
    assert.equal(rejected.status, "rejected");
    assert.equal(rejected.reviewNote, feedback);
    assert.equal(rejected.evidenceNote, "");
    assert.equal(rejected.registrationNumber, "REG-1234");
    assert.equal(
      (await f.call("POST", submit, { ...body, expectedRevision: pending.revision }, owner)).status,
      409,
    );
    const updatedEvidence =
      "A corrected private registry record https://registry.example.test/organisation/matching and identity details.";
    assert.equal(
      (
        await f.call(
          "POST",
          submit,
          { ...body, note: updatedEvidence, expectedRevision: rejected.revision },
          owner,
        )
      ).status,
      200,
    );
    const resubmitted = (await f.call("GET", path, undefined, manager)).body.data;
    assert.equal(resubmitted.status, "pending");
    assert.equal(resubmitted.evidenceNote, updatedEvidence);
    assert.equal(resubmitted.reviewNote, "");
    assert.equal(
      (
        await f.call(
          "POST",
          `/admin/organisations/${slug}/review`,
          {
            decision: "verified",
            note: "Official registry independently checked and identity confirmed.",
            expectedRevision: resubmitted.revision,
          },
          admin,
        )
      ).status,
      200,
    );
    const verified = (await f.call("GET", path, undefined, owner)).body.data;
    assert.equal(verified.verified, true);
    assert.equal(verified.status, "verified");
    assert.match(verified.reviewNote, /independently checked/);
    assert.equal(verified.evidenceNote, "");
    assert.equal(
      (await f.call("POST", submit, { ...body, expectedRevision: verified.revision }, owner))
        .status,
      409,
    );
    const before = await f.call("GET", "/notifications", undefined, owner);
    assert.ok(
      before.body.data.notifications.some(
        (n: { title: string }) => n.title === "Organisation verification: verified",
      ),
    );
  },
);

test("legacy verification submissions remain supported and authorities use their own review", async (t) => {
  const f = await civicFixture(t),
    owner = await f.login("verification-legacy@example.test");
  for (const kind of ["collective", "government"]) {
    const created = await f.call(
      "POST",
      "/organisations",
      {
        name: `Verification ${kind}`,
        kind,
        summary: "Neighbours caring for shared community gardens.",
        about: "A disposable organisation for verification compatibility coverage.",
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
    const submitted = await f.call(
      "POST",
      `/organisations/${slug}/verification`,
      {
        registrationNumber: "REG-5678",
        note: "Official registration evidence for independent administrator review.",
      },
      owner,
    );
    assert.equal(submitted.status, kind === "government" ? 409 : 200);
    const read = await f.call("GET", `/workspace/${slug}/verification`, undefined, owner);
    assert.equal(read.status, kind === "government" ? 409 : 200);
  }
});
