import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { externalLinkSchema, type PersonalDetails } from "@urbankind/shared";
import { civicFixture } from "./helpers/fixture.ts";

const publishedLink = {
  id: randomUUID(),
  platform: "discord" as const,
  label: "Join our community",
  url: "https://discord.gg/community",
  published: true,
};
const privateLink = {
  id: randomUUID(),
  platform: "whatsapp" as const,
  label: "Draft community invite",
  url: "https://chat.whatsapp.com/draft",
  published: false,
};
const details: PersonalDetails = {
  bio: "I enjoy helping neighbours grow greener spaces.",
  avatar: "",
  skills: ["Gardening"],
  languages: ["English", "Hindi"],
  availability: "weekends",
  visibility: "private",
  showCommunity: false,
  links: [publishedLink, privateLink],
};

test("external links validate HTTPS, destination hosts and explicit publication", () => {
  for (const url of [
    "javascript:alert(1)",
    "http://discord.gg/hello",
    "https://discord.gg.evil.test/invite",
    "https://discord.gg@evil.test/invite",
    "https://discord.gg:8443/invite",
    "not a URL",
  ])
    assert.equal(externalLinkSchema.safeParse({ ...publishedLink, url }).success, false, url);
  assert.equal(
    externalLinkSchema.parse({ ...publishedLink, published: undefined }).published,
    false,
  );
  assert.equal(
    externalLinkSchema.safeParse({ ...publishedLink, audience: "members" }).success,
    false,
  );
});

test(
  "profile publication, organisation editing and identity review boundaries",
  { timeout: 90000 },
  async (t) => {
    const { call, login, db, app, uploadImage, editOrganisation, reviewOrganisation } =
      await civicFixture(t);
    const owner = await login("profile-owner@example.test");
    const outsider = await login("profile-outsider@example.test");
    const member = await login("profile-member@example.test");
    const admin = await login("profile-admin@example.test");
    const me = await call("GET", "/me", undefined, owner);
    const publicId = me.body.data.user.profile.publicId;
    const publicPath = `/people/${publicId}`;
    let avatar = "";
    let orgSlug = "";

    await t.test(
      "new profiles are private and account responses are never publicly cached",
      async () => {
        assert.equal(me.body.data.user.profile.visibility, "private");
        assert.equal(me.response.headers["cache-control"], "private,no-store");
        assert.equal((await call("GET", publicPath)).status, 404);
        assert.equal((await call("PATCH", "/me/profile", details)).status, 401);
      },
    );

    await t.test("avatar ownership and publication are enforced by the media API", async () => {
      avatar = await uploadImage(owner);
      const foreign = await call("PATCH", "/me/profile", { ...details, avatar }, outsider);
      assert.equal(foreign.status, 400);
      assert.equal((await call("PATCH", "/me/profile", { ...details, avatar }, owner)).status, 200);
      assert.equal((await app.inject({ method: "GET", url: `/media/${avatar}` })).statusCode, 404);
      assert.equal(
        (await app.inject({ method: "GET", url: `/uploads/${avatar}` })).statusCode,
        404,
      );
      const image = await app.inject({
        method: "GET",
        url: `/media/${avatar}`,
        headers: { cookie: owner },
      });
      assert.equal(image.statusCode, 200);
      assert.equal(image.headers["cache-control"], "private,no-store");
    });

    await t.test(
      "public profile allowlist excludes account identifiers, home and draft links",
      async () => {
        assert.equal(
          (
            await call(
              "PATCH",
              "/me",
              {
                name: "Asha Neighbour",
                city: "mumbai",
                neighbourhood: "Private neighbourhood",
                interests: "Community gardens",
                role: "volunteer",
              },
              owner,
            )
          ).status,
          200,
        );
        assert.equal(
          (await call("PATCH", "/me/profile", { ...details, avatar, visibility: "public" }, owner))
            .status,
          200,
        );
        const result = await call("GET", publicPath);
        assert.equal(result.status, 200);
        const profile = result.body.data.profile;
        assert.deepEqual(
          Object.keys(profile).sort(),
          [
            "publicId",
            "name",
            "avatarUrl",
            "bio",
            "interests",
            "skills",
            "languages",
            "availability",
            "community",
            "links",
          ].sort(),
        );
        assert.equal(profile.community, null);
        assert.deepEqual(profile.links, [publishedLink]);
        assert.equal(result.response.body.includes("profile-owner@example.test"), false);
        assert.equal(result.response.body.includes("Private neighbourhood"), false);
        assert.equal(
          (await app.inject({ method: "GET", url: `/media/${avatar}` })).statusCode,
          200,
        );
        assert.equal(
          (await app.inject({ method: "GET", url: `/uploads/${avatar}` })).statusCode,
          200,
        );
        await call(
          "PATCH",
          "/me/profile",
          { ...details, avatar, visibility: "public", showCommunity: true },
          owner,
        );
        const community = (await call("GET", publicPath)).body.data.profile.community;
        assert.deepEqual(Object.keys(community).sort(), ["name", "region", "country"].sort());
        assert.equal(community.name, "Mumbai");
        await call("PATCH", "/me/profile", { ...details, avatar }, owner);
        assert.equal((await call("GET", publicPath)).status, 404);
        assert.equal(
          (await app.inject({ method: "GET", url: `/media/${avatar}` })).statusCode,
          404,
        );
        assert.equal(
          (await app.inject({ method: "GET", url: `/uploads/${avatar}` })).statusCode,
          404,
        );
      },
    );

    await t.test("invalid profile content cannot alter the previous saved profile", async () => {
      for (const change of [
        { links: [{ ...publishedLink, url: "https://evil.test" }] },
        { links: [publishedLink, publishedLink] },
        { bio: "x".repeat(601) },
        { visibility: "official" },
        { admin: true },
      ])
        assert.equal(
          (await call("PATCH", "/me/profile", { ...details, ...change }, owner)).status,
          400,
        );
      const saved = (await call("GET", "/me", undefined, owner)).body.data.user;
      assert.equal(saved.admin, false);
      assert.equal(saved.profile.bio, details.bio);
    });

    await t.test(
      "organisation editors enforce managers and keep draft links and evidence private",
      async () => {
        const created = await call(
          "POST",
          "/organisations",
          {
            name: "Neighbourhood Garden Collective",
            kind: "collective",
            summary: "Bringing neighbours together to grow green spaces.",
            about: "Our collective helps local communities care for shared gardens.",
            focus: "Community gardens",
            city: "pune",
            neighbourhood: "Central",
            website: "",
            cover: "",
          },
          owner,
        );
        assert.equal(created.status, 201, created.response.body);
        orgSlug = created.body.data.slug;
        assert.equal(
          (
            await call(
              "POST",
              `/organisations/${orgSlug}/members`,
              { email: "profile-member@example.test", role: "member" },
              owner,
            )
          ).status,
          200,
        );
        assert.equal((await call("GET", `/workspace/${orgSlug}/profile`)).status, 401);
        for (const cookie of [outsider, member]) {
          assert.equal(
            (await call("GET", `/workspace/${orgSlug}/profile`, undefined, cookie)).status,
            403,
          );
          assert.equal(
            (await editOrganisation(orgSlug, { name: "Unauthorised new name" }, cookie)).status,
            403,
          );
        }
        const update = await editOrganisation(
          orgSlug,
          {
            logo: avatar,
            cover: avatar,
            city: "mumbai",
            neighbourhood: "Harbour",
            serviceAreas: ["Mumbai", "Pune"],
            languages: ["Hindi", "English"],
            foundingYear: 2018,
            contactEmail: "contact@example.test",
            contactPhone: "+91 90000 00000",
            publicAddress: "Community centre",
            links: [publishedLink, privateLink],
          },
          owner,
        );
        assert.equal(update.status, 200, update.response.body);
        const publicOrg = (await call("GET", `/organisations/${orgSlug}`)).body.data.organisation;
        assert.equal(publicOrg.contactEmail, "contact@example.test");
        assert.equal(publicOrg.citySlug, "mumbai");
        assert.deepEqual(publicOrg.links, [publishedLink]);
        assert.deepEqual(publicOrg.serviceAreas, ["Mumbai", "Pune"]);
        assert.equal(publicOrg.logo, `/media/${avatar}`);
        assert.equal("owner_id" in publicOrg, false);
        assert.equal("registrationNumber" in publicOrg, false);
        const workspace = (await call("GET", `/workspace/${orgSlug}/profile`, undefined, owner))
          .body.data.profile;
        assert.deepEqual(workspace.links, [publishedLink, privateLink]);
        assert.equal(
          (await editOrganisation(orgSlug, { logo: await uploadImage(outsider) }, owner)).status,
          400,
        );
        assert.equal(
          (await editOrganisation(orgSlug, { kind: "government", verified: true }, owner)).status,
          400,
        );
      },
    );

    await t.test(
      "identity changes invalidate review but ordinary edits preserve it, with audits",
      async () => {
        assert.equal(
          (
            await call(
              "POST",
              `/organisations/${orgSlug}/verification`,
              {
                registrationNumber: "TEST-001",
                note: "Synthetic registration evidence for this isolated identity review.",
              },
              owner,
            )
          ).status,
          200,
        );
        assert.equal(
          (
            await reviewOrganisation(
              orgSlug,
              {
                decision: "verified",
                note: "Synthetic identity reviewed in the isolated test schema.",
              },
              admin,
            )
          ).status,
          200,
        );
        const bio = await editOrganisation(
          orgSlug,
          { about: "Our community welcomes volunteers from every neighbourhood." },
          owner,
        );
        assert.equal(bio.status, 200);
        assert.equal(bio.body.data.reviewRequired, false);
        assert.equal(
          (await call("GET", `/organisations/${orgSlug}`)).body.data.organisation.verified,
          true,
        );
        const rename = await editOrganisation(
          orgSlug,
          { name: "Neighbourhood Green Collective" },
          owner,
        );
        assert.equal(rename.body.data.reviewRequired, true);
        const org = (await call("GET", `/organisations/${orgSlug}`)).body.data.organisation;
        assert.equal(org.verified, false);
        assert.equal(org.verificationStatus, "unverified");
        assert.equal(org.slug, orgSlug);
        const audit = await db.execute(sql`SELECT action FROM audit_logs WHERE target=${orgSlug}`);
        assert.ok(audit.some((event) => event.action === "organisation.identity_changed"));
        const [record] = await db.execute(
          sql`SELECT registration_number, verification_note FROM organisations WHERE slug=${orgSlug}`,
        );
        assert.equal(record.registration_number, null);
        assert.equal(record.verification_note, null);
      },
    );

    await t.test(
      "legacy images remain readable only while published civic records reference them",
      async () => {
        const legacy = await uploadImage(owner);
        await db.execute(
          sql`DELETE FROM media WHERE key=${legacy} AND owner_id='profile-owner@example.test'`,
        );
        await db.execute(
          sql`UPDATE organisations SET cover_url=${`/uploads/${legacy}`} WHERE slug=${orgSlug}`,
        );
        assert.equal(
          (await app.inject({ method: "GET", url: `/uploads/${legacy}` })).statusCode,
          200,
        );
        await db.execute(sql`UPDATE organisations SET cover_url='' WHERE slug=${orgSlug}`);
        assert.equal(
          (await app.inject({ method: "GET", url: `/uploads/${legacy}` })).statusCode,
          404,
        );
      },
    );
  },
);
