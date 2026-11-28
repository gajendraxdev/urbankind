import test from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, sign } from "node:crypto";
import sharp from "sharp";
import { sql } from "drizzle-orm";
import { civicFixture } from "./helpers/fixture.ts";
const emptyDetails = {
  bio: "",
  avatar: "",
  skills: [],
  languages: [],
  availability: "not_specified",
  visibility: "private",
  showCommunity: false,
  links: [],
};

test("Google profile photos and privacy", { timeout: 60000 }, async (t) => {
  const f = await civicFixture(t);
  const { googlePhotoUrl, importGoogleProfilePhoto } =
    await import("../src/services/google-profile-photo.ts");
  const { processNextGooglePhoto } = await import("../src/services/google-photo-queue.ts");
  await t.test(
    "Google photo URLs reject arbitrary hosts, credentials, insecure schemes and ports",
    () => {
      assert.equal(
        googlePhotoUrl("https://lh3.googleusercontent.com/a/photo=s96-c")?.hostname,
        "lh3.googleusercontent.com",
      );
      for (const value of [
        undefined,
        {},
        "",
        "http://lh3.googleusercontent.com/a",
        "https://127.0.0.1/a",
        "https://lh3.googleusercontent.com.evil.test/a",
        "https://evil.test/a",
        "https://user:secret@lh3.googleusercontent.com/a",
        "https://lh3.googleusercontent.com:8443/a",
        "data:image/png;base64,a",
      ])
        assert.equal(googlePhotoUrl(value), null);
    },
  );

  await t.test(
    "verified Google login imports a private owned photo and respects later manual replacement and removal",
    async (t) => {
      const { config } = await import("../src/config.ts");
      config.googleClientId = "fixture-google-client";
      config.googleSecret = "fixture-only-secret";
      const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
      const photo = await sharp({
        create: { width: 32, height: 48, channels: 3, background: "#50876b" },
      })
        .png()
        .toBuffer();
      const picture = "https://lh3.googleusercontent.com/a/fixture-photo=s96-c";
      const email = "google-photo@example.test";
      let idToken = "",
        imageRequests = 0;
      let imageUnavailable = false;
      t.mock.method(globalThis, "fetch", async (input: string | URL) => {
        const url = String(input);
        if (url === "https://oauth2.googleapis.com/token")
          return Response.json({ id_token: idToken });
        if (url === "https://www.googleapis.com/oauth2/v3/certs")
          return Response.json({
            keys: [{ ...publicKey.export({ format: "jwk" }), kid: "fixture-key" }],
          });
        assert.equal(url, picture);
        imageRequests++;
        if (imageUnavailable) throw new Error("Photo unavailable");
        return new Response(photo, { headers: { "content-type": "image/png" } });
      });
      async function login(wrongNonce = false) {
        const startResponse = await f.app.inject({
          method: "GET",
          url: "/auth/google?next=%2Fyou",
        });
        const start = { status: startResponse.statusCode, response: startResponse };
        assert.equal(start.status, 302);
        const params = new URL(start.response.headers.location!).searchParams;
        const header = Buffer.from(JSON.stringify({ alg: "RS256", kid: "fixture-key" })).toString(
          "base64url",
        );
        const payload = Buffer.from(
          JSON.stringify({
            iss: "https://accounts.google.com",
            aud: config.googleClientId,
            exp: Math.floor(Date.now() / 1000) + 600,
            nonce: wrongNonce ? "wrong" : params.get("nonce"),
            email,
            email_verified: true,
            name: "Aditi Rao",
            picture,
          }),
        ).toString("base64url");
        idToken = `${header}.${payload}.${sign("RSA-SHA256", Buffer.from(`${header}.${payload}`), privateKey).toString("base64url")}`;
        const oauth = start.response.cookies.find((c) => c.name === "uk_oauth")!;
        const response = await f.app.inject({
          method: "GET",
          url: `/auth/google/callback?code=fixture-code&state=${params.get("state")}`,
          headers: { cookie: `uk_oauth=${encodeURIComponent(oauth.value)}` },
        });
        return { status: response.statusCode, response };
      }
      const invalid = await login(true);
      assert.match(invalid.response.headers.location!, /error=google/);
      assert.equal(imageRequests, 0);
      imageUnavailable = true;
      const withoutPhoto = await login();
      assert.equal(withoutPhoto.status, 302);
      assert.doesNotMatch(withoutPhoto.response.headers.location!, /error=google/);
      assert.ok(withoutPhoto.response.cookies.some((c) => c.name === "uk_session"));
      assert.equal(imageRequests, 0, "OAuth completes before downloading or storing the photo.");
      assert.equal(await processNextGooglePhoto(f.db), true);
      assert.equal(imageRequests, 1);
      await f.db.execute(sql`UPDATE google_photo_jobs SET available_at=now()`);
      imageUnavailable = false;
      const result = await login();
      assert.equal(result.status, 302, result.response.body);
      assert.doesNotMatch(result.response.headers.location!, /error=google/);
      const cookie = `uk_session=${result.response.cookies.find((c) => c.name === "uk_session")!.value}`;
      assert.equal(imageRequests, 1, "Repeated login does not process the pending job inline.");
      assert.equal(await processNextGooglePhoto(f.db), true);
      const me = (await f.call("GET", "/me", undefined, cookie)).body.data.user;
      assert.equal(me.name, "Aditi Rao");
      assert.match(me.profile.avatar, /^avatars\/[a-f0-9]+\.jpg$/);
      assert.equal(me.profile.visibility, "private");
      assert.equal(imageRequests, 2);
      assert.equal(
        (await f.app.inject({ method: "GET", url: me.profile.avatarUrl, headers: { cookie } }))
          .statusCode,
        200,
      );
      assert.notEqual(
        (await f.app.inject({ method: "GET", url: me.profile.avatarUrl })).statusCode,
        200,
      );
      const media = await f.db.execute(
        sql`SELECT owner_id,mime FROM media WHERE key=${me.profile.avatar}`,
      );
      assert.equal(media[0].owner_id, email);
      assert.equal(media[0].mime, "image/jpeg");
      const manual = await f.uploadImage(cookie);
      assert.equal((await f.editProfile({ ...emptyDetails, avatar: manual }, cookie)).status, 200);
      await login();
      assert.equal(
        (await f.call("GET", "/me", undefined, cookie)).body.data.user.profile.avatar,
        manual,
      );
      assert.equal(imageRequests, 2);
      assert.equal((await f.editProfile(emptyDetails, cookie)).status, 200);
      await login();
      assert.equal(
        (await f.call("GET", "/me", undefined, cookie)).body.data.user.profile.avatar,
        "",
      );
      assert.equal(imageRequests, 2);
    },
  );

  await t.test(
    "photo failures and a simultaneous manual upload never overwrite the user's choice",
    async (t) => {
      const cookie = await f.login("google-race@example.test");
      const url = "https://lh4.googleusercontent.com/fixture-photo";
      const photo = await sharp({
        create: { width: 32, height: 32, channels: 3, background: "#30886b" },
      })
        .png()
        .toBuffer();
      for (const fetcher of [
        async () => {
          throw new Error("Google unavailable");
        },
        async () => new Response("Unavailable", { status: 503 }),
        async () => new Response(photo, { headers: { "content-length": "2000001" } }),
        async () => new Response(new Uint8Array(2_000_001)),
        async () => new Response("This is not an image"),
      ])
        assert.equal(
          await importGoogleProfilePhoto(f.db, "google-race@example.test", url, fetcher),
          "unavailable",
        );
      assert.equal(
        (await f.call("GET", "/me", undefined, cookie)).body.data.user.profile.avatar,
        "",
      );
      let arrived!: () => void, resume!: () => void;
      const waiting = new Promise<void>((resolve) => {
        arrived = resolve;
      });
      const released = new Promise<void>((resolve) => {
        resume = resolve;
      });
      const importing = importGoogleProfilePhoto(
        f.db,
        "google-race@example.test",
        url,
        async (_url, init) => {
          assert.equal(init?.redirect, "error");
          arrived();
          await released;
          return new Response(photo);
        },
      );
      try {
        await waiting;
        const manual = await f.uploadImage(cookie);
        assert.equal(
          (await f.editProfile({ ...emptyDetails, avatar: manual }, cookie)).status,
          200,
        );
        resume();
        assert.equal(await importing, "skipped");
        assert.equal(
          (await f.call("GET", "/me", undefined, cookie)).body.data.user.profile.avatar,
          manual,
        );
      } finally {
        resume();
        await importing;
      }
    },
  );

  await t.test(
    "public comments and replies show photos without publishing private profiles",
    async (t) => {
      const owner = await f.login("avatar-author@example.test");
      const other = await f.login("avatar-neighbour@example.test");
      const photo = await f.uploadImage(owner);
      await f.editProfile({ ...emptyDetails, avatar: photo }, owner);
      const me = (await f.call("GET", "/me", undefined, owner)).body.data.user;
      assert.equal((await f.app.inject({ method: "GET", url: `/media/${photo}` })).statusCode, 404);
      await f.db.execute(
        sql`INSERT INTO issues(slug,title,summary,category,severity,status,neighbourhood,address,lat,lng,photo_url,reporter_name,publication_status) VALUES ('avatar-discussion','Garden waste','Waste is blocking a shared garden entrance.','waste','low','reported','Central','Garden entrance',18.52,73.85,'','Neighbour','published')`,
      );
      const base = "/discussions/issue/avatar-discussion";
      const root = await f.call(
        "POST",
        `${base}/comments`,
        { body: "Neighbours can help clear this entrance." },
        owner,
      );
      const id = root.body.data.id;
      await f.call(
        "POST",
        `${base}/comments`,
        { body: "I can help with this activity.", parentId: id },
        owner,
      );
      for (const reader of [undefined, other]) {
        const page = (await f.call("GET", base, undefined, reader)).body.data;
        assert.equal(page.comments[0].author.avatarUrl, `/media/${photo}`);
        assert.equal(page.comments[0].replies[0].author.avatarUrl, `/media/${photo}`);
        assert.equal(page.comments[0].author.publicId, null);
        assert.equal(page.comments[0].replies[0].author.publicId, null);
        assert.equal(
          (await f.call("GET", `/people/${me.profile.publicId}`, undefined, reader)).status,
          404,
        );
        assert.equal(
          (
            await f.app.inject({
              method: "GET",
              url: `/media/${photo}`,
              headers: reader ? { cookie: reader } : {},
            })
          ).statusCode,
          200,
        );
      }
      assert.equal(
        (await f.call("GET", base, undefined, owner)).body.data.comments[0].author.avatarUrl,
        `/media/${photo}`,
      );
      await f.editProfile({ ...emptyDetails, avatar: photo, visibility: "public" }, owner);
      const page = (await f.call("GET", base)).body.data;
      assert.equal(page.comments[0].author.avatarUrl, `/media/${photo}`);
      assert.equal(page.comments[0].replies[0].author.avatarUrl, `/media/${photo}`);
      assert.equal(
        (await f.call("GET", `${base}/comments/${id}/replies`)).body.data.replies[0].author
          .avatarUrl,
        `/media/${photo}`,
      );
      assert.equal((await f.app.inject({ method: "GET", url: `/media/${photo}` })).statusCode, 200);
    },
  );
});
