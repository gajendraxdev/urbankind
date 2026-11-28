import test from "node:test";
import assert from "node:assert/strict";
import { sql } from "drizzle-orm";
import { profileContentFromAccount } from "@urbankind/shared";
import { civicFixture } from "./helpers/fixture.ts";

test("scoped profile settings keep photo, content and privacy changes independent", async (t) => {
  const f = await civicFixture(t);
  const owner = await f.login("settings-owner@example.test"),
    other = await f.login("settings-other@example.test");
  const me = async () => (await f.call("GET", "/me", undefined, owner)).body.data.user;
  const initial = await me(),
    content = profileContentFromAccount(initial),
    privacy = { visibility: "private", showCommunity: false };
  const a = await f.uploadImage(owner),
    b = await f.uploadImage(owner),
    foreign = await f.uploadImage(other);
  for (const route of ["photo", "details", "privacy"])
    assert.equal((await f.call("PATCH", `/me/profile/${route}`, {})).status, 401);
  assert.equal((await f.call("GET", "/me/profile/preview")).status, 401);
  assert.equal(
    (await f.call("PATCH", "/me/profile/photo", { avatar: foreign, expectedAvatar: "" }, owner))
      .status,
    400,
  );
  assert.equal(
    (
      await f.call(
        "PATCH",
        "/me/profile/photo",
        { avatar: a, expectedAvatar: "", avatarSource: "google" },
        owner,
      )
    ).status,
    400,
  );
  const photo = await f.call(
    "PATCH",
    "/me/profile/photo",
    { avatar: a, expectedAvatar: "" },
    owner,
  );
  assert.equal(photo.status, 200, photo.response.body);
  const retry = await f.call(
    "PATCH",
    "/me/profile/photo",
    { avatar: a, expectedAvatar: "" },
    owner,
  );
  assert.equal(retry.status, 200);
  assert.equal(retry.body.data.profile.revision, photo.body.data.profile.revision);
  assert.equal(
    (await f.call("PATCH", "/me/profile/photo", { avatar: b, expectedAvatar: "" }, owner)).status,
    409,
  );
  const details = {
    ...content,
    name: "Aditi Rao",
    bio: "I care for shared neighbourhood gardens.",
    skills: ["Gardening"],
    languages: ["English"],
  };
  const edited = await f.call(
    "PATCH",
    "/me/profile/details",
    { details, expected: content },
    owner,
  );
  assert.equal(edited.status, 200, edited.response.body);
  assert.equal(edited.body.data.profile.avatar, a);
  assert.equal(edited.body.data.profile.visibility, "private");
  const published = { visibility: "public", showCommunity: true };
  assert.equal(
    (await f.call("PATCH", "/me/profile/privacy", { privacy: published, expected: privacy }, owner))
      .status,
    200,
  );
  // A photo saved while a details draft is open must not invalidate or overwrite that draft.
  assert.equal(
    (await f.call("PATCH", "/me/profile/photo", { avatar: b, expectedAvatar: a }, owner)).status,
    200,
  );
  const second = { ...details, bio: "A new introduction saved after a photo and privacy change." };
  const invalidContent = await f.call(
    "PATCH",
    "/me/profile/details",
    { details: { ...second, bio: "x".repeat(601) }, expected: details },
    owner,
  );
  assert.equal(invalidContent.status, 400);
  assert.ok(
    invalidContent.body.error.details.issues.some(
      (issue: { path: (string | number)[] }) => issue.path.join(".") === "details.bio",
    ),
  );
  assert.ok(invalidContent.body.error.details.fieldErrors.details.length > 0);
  assert.equal(JSON.stringify(invalidContent.body.error.details).includes("x".repeat(601)), false);
  assert.equal(
    (await f.call("PATCH", "/me/profile/details", { details: second, expected: details }, owner))
      .status,
    200,
  );
  const current = await me();
  assert.equal(current.profile.avatar, b);
  assert.equal(current.profile.visibility, "public");
  assert.equal(current.profile.showCommunity, true);
  assert.equal(current.profile.bio, second.bio);
  assert.equal(current.name, "Aditi Rao");
  assert.equal(
    (
      await f.call(
        "PATCH",
        "/me/profile/details",
        { details: { ...details, bio: "Stale draft" }, expected: content },
        owner,
      )
    ).status,
    409,
  );
  assert.equal(
    (await f.call("PATCH", "/me/profile/privacy", { privacy, expected: privacy }, owner)).status,
    409,
  );
  assert.equal(
    (
      await f.call(
        "PATCH",
        "/me/profile/details",
        { details: { ...second, visibility: "private" }, expected: second },
        owner,
      )
    ).status,
    400,
  );
  assert.equal(
    (
      await f.call(
        "PATCH",
        "/me/profile/privacy",
        { privacy: { ...privacy, avatar: a }, expected: published },
        owner,
      )
    ).status,
    400,
  );
  assert.equal(
    (
      await f.call(
        "PATCH",
        "/me/profile/details",
        { details: { ...second, city: "missing-city", name: "Should not save" }, expected: second },
        owner,
      )
    ).status,
    400,
  );
  assert.equal((await me()).name, "Aditi Rao");
  const session = await f.db.execute(
    sql`SELECT name FROM sessions WHERE user_id='settings-owner@example.test'`,
  );
  assert.equal(session[0].name, "Aditi Rao");
  assert.equal(
    (await f.call("PATCH", "/me/profile/privacy", { privacy, expected: published }, owner)).status,
    200,
  );
  assert.equal((await f.call("GET", `/people/${current.profile.publicId}`)).status, 404);
  const preview = await f.call("GET", "/me/profile/preview", undefined, owner);
  assert.equal(preview.status, 200);
  assert.equal(preview.body.data.profile.bio, second.bio);
  assert.equal(preview.body.data.profile.avatarUrl, `/media/${b}`);
  assert.ok(!JSON.stringify(preview.body).includes("@example.test"));
  assert.equal(
    (await f.call("PATCH", "/me/profile/photo", { avatar: "", expectedAvatar: b }, owner)).status,
    200,
  );
  assert.equal(
    (await f.call("PATCH", "/me/profile/photo", { avatar: "", expectedAvatar: b }, owner)).status,
    200,
  );
  const removed = await me();
  assert.equal(removed.profile.avatar, "");
  assert.equal(removed.profile.bio, second.bio);
  assert.equal(removed.profile.visibility, "private");
  const source = await f.db.execute(
    sql`SELECT avatar_source FROM profiles WHERE user_id='settings-owner@example.test'`,
  );
  assert.equal(source[0].avatar_source, "none");
});
