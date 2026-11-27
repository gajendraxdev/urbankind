import test from "node:test";
import assert from "node:assert/strict";
import { uploadImage, type UploadStage } from "../lib/upload.ts";
test("direct uploads report real preparation, transfer and processing stages", async (t) => {
  const stages: UploadStage[] = [],
    paths: string[] = [];
  t.mock.method(globalThis, "fetch", async (input: string | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    paths.push(url.pathname);
    if (url.pathname === "/media/options")
      return Response.json({ ok: true, data: { direct: true } });
    if (url.pathname === "/media/uploads")
      return Response.json({
        ok: true,
        data: {
          id: "fixture",
          url: "https://storage.example.test/image",
          headers: { "Content-Type": "image/png" },
        },
      });
    if (url.hostname === "storage.example.test") {
      assert.equal(init?.credentials, "omit");
      return new Response(null, { status: 200 });
    }
    assert.equal(url.pathname, "/media/uploads/fixture/complete");
    return Response.json({
      ok: true,
      data: { key: "avatars/fixture.jpg", url: "/media/avatars/fixture.jpg" },
    });
  });
  const result = await uploadImage(new Blob(["synthetic image"], { type: "image/png" }), {
    onStage: (stage) => stages.push(stage),
  });
  assert.deepEqual(stages, ["preparing", "uploading", "processing"]);
  assert.equal(result.key, "avatars/fixture.jpg");
  assert.deepEqual(paths, [
    "/media/options",
    "/media/uploads",
    "/image",
    "/media/uploads/fixture/complete",
  ]);
});
test("local uploads and failed transfers never claim that the profile was saved", async (t) => {
  const stages: UploadStage[] = [];
  t.mock.method(globalThis, "fetch", async (input: string | URL) =>
    new URL(String(input)).pathname === "/media/options"
      ? Response.json({ ok: true, data: { direct: false } })
      : Response.json({ ok: false, error: { message: "Upload failed" } }, { status: 503 }),
  );
  await assert.rejects(
    uploadImage(new Blob(["image"], { type: "image/png" }), {
      onStage: (stage) => stages.push(stage),
    }),
    /Upload failed/,
  );
  assert.deepEqual(stages, ["preparing", "uploading"]);
  await assert.rejects(uploadImage(new Blob([new Uint8Array(5_000_001)])), /smaller/);
});
