import test from "node:test";
import assert from "node:assert/strict";
import { sql } from "drizzle-orm";
import sharp from "sharp";
import { civicFixture } from "./helpers/fixture.ts";
import { enqueueGooglePhoto, processNextGooglePhoto } from "../src/services/google-photo-queue.ts";

test("Google photo jobs survive retries, recover stale claims and respect manual changes", async (t) => {
  const f = await civicFixture(t);
  const user = "queued-google@example.test";
  const cookie = await f.login(user);
  const url = "https://lh3.googleusercontent.com/synthetic";
  await enqueueGooglePhoto(f.db, user, "https://example.test/not-google");
  assert.equal(await processNextGooglePhoto(f.db), false);
  await enqueueGooglePhoto(f.db, user, url);
  await enqueueGooglePhoto(f.db, user, url);
  assert.equal((await f.call("GET", "/me", undefined, cookie)).body.data.user.photoPending, true);
  assert.equal((await f.db.execute(sql`SELECT count(*)::int AS n FROM google_photo_jobs`))[0].n, 1);
  for (let attempt = 1; attempt <= 3; attempt++) {
    assert.equal(
      await processNextGooglePhoto(f.db, async () => new Response("unavailable", { status: 503 })),
      true,
    );
    const [job] = await f.db.execute(
      sql`SELECT status,attempts,picture_url FROM google_photo_jobs`,
    );
    assert.equal(job.attempts, attempt);
    assert.equal(job.status, attempt === 3 ? "failed" : "pending");
    assert.equal(
      (await f.call("GET", "/me", undefined, cookie)).body.data.user.photoPending,
      attempt < 3,
    );
    if (attempt < 3) {
      assert.equal(await processNextGooglePhoto(f.db), false);
      await f.db.execute(sql`UPDATE google_photo_jobs SET available_at=now()`);
    } else assert.equal(job.picture_url, "");
  }
  await enqueueGooglePhoto(f.db, user, url);
  await f.db.execute(
    sql`UPDATE google_photo_jobs SET status='processing',attempts=1,locked_at=now()-interval '6 minutes'`,
  );
  const image = await sharp({
    create: { width: 60, height: 60, channels: 3, background: "#375f42" },
  })
    .png()
    .toBuffer();
  let release!: () => void, started!: () => void;
  const waiting = new Promise<void>((r) => (started = r)),
    hold = new Promise<void>((r) => (release = r));
  const processing = processNextGooglePhoto(f.db, async () => {
    started();
    await hold;
    return new Response(image);
  });
  try {
    await waiting;
    assert.equal(
      await processNextGooglePhoto(f.db),
      false,
      "A live lease cannot be claimed twice.",
    );
    const manual = await f.uploadImage(cookie);
    await f.db.execute(
      sql`UPDATE profiles SET avatar_key=${manual},avatar_source='manual' WHERE user_id=${user}`,
    );
    release();
    await processing;
    const [profile] = await f.db.execute(
      sql`SELECT avatar_key FROM profiles WHERE user_id=${user}`,
    );
    assert.equal(profile.avatar_key, manual, "An in-flight import cannot replace a manual photo.");
    assert.equal(
      (await f.db.execute(sql`SELECT status FROM google_photo_jobs`))[0].status,
      "completed",
    );
    await enqueueGooglePhoto(f.db, user, url);
    assert.equal(await processNextGooglePhoto(f.db), false);
    await f.db.execute(
      sql`UPDATE profiles SET avatar_key='',avatar_source='manual' WHERE user_id=${user}`,
    );
    await enqueueGooglePhoto(f.db, user, url);
    assert.equal(
      await processNextGooglePhoto(f.db),
      false,
      "Explicit removal suppresses a later import.",
    );
  } finally {
    release();
    await processing;
  }
});
