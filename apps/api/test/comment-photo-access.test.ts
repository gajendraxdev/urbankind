import test from "node:test";
import assert from "node:assert/strict";
import { sql } from "drizzle-orm";
import { civicFixture } from "./helpers/fixture.ts";

test(
  "comment photo access is independent of profile publication",
  { timeout: 90000 },
  async (t) => {
    const f = await civicFixture(t);
    const { readableMedia } = await import("../src/services/media-records.ts");
    const reader = await f.login("photo-reader@example.test");
    const [org] = await f.db.execute(
      sql`INSERT INTO organisations(slug,name,kind,summary,about,focus,neighbourhood,cover_url) VALUES('photo-access-org','Community group','collective','Local activities','Local community activities','Public spaces','Central','') RETURNING id`,
    );
    async function imageStatus(key: string, cookie?: string) {
      return (
        await f.app.inject({
          method: "GET",
          url: `/media/${key}`,
          headers: cookie ? { cookie } : {},
        })
      ).statusCode;
    }
    for (const kind of ["issue", "post", "mission"] as const)
      await t.test(kind, async () => {
        const owner = await f.login(`photo-${kind}@example.test`);
        const photo = await f.uploadImage(owner);
        assert.equal(
          (await f.call("PATCH", "/me/profile/photo", { avatar: photo, expectedAvatar: "" }, owner))
            .status,
          200,
        );
        const account = (await f.call("GET", "/me", undefined, owner)).body.data.user;
        assert.equal(account.profile.visibility, "private");
        assert.equal(
          await imageStatus(photo),
          404,
          "Unpublished private photo is not made public just by uploading",
        );
        assert.equal(await imageStatus(photo, reader), 404);
        let ref = `photo-access-${kind}`;
        if (kind === "issue")
          await f.db.execute(
            sql`INSERT INTO issues(slug,title,summary,category,severity,status,neighbourhood,address,lat,lng,photo_url,reporter_name,publication_status) VALUES(${ref},'A blocked walkway','Waste obstructs a shared walkway','waste','low','reported','Central','Main street',18.52,73.85,'','Neighbour','published')`,
          );
        else if (kind === "post") {
          const [post] = await f.db.execute(
            sql`INSERT INTO posts(org_id,author_id,body,city_slug) VALUES(${org.id},${`photo-${kind}@example.test`},'Planning a community activity','pune') RETURNING id`,
          );
          ref = String(post.id);
        } else
          await f.db.execute(
            sql`INSERT INTO missions(slug,org_id,title,summary,neighbourhood,address,lat,lng,starts_at,volunteer_goal,photo_url,safety,bring) VALUES(${ref},${org.id},'Neighbourhood cleanup','A supervised community cleanup','Central','Main street',18.52,73.85,now()+interval '7 days',10,'','Follow organiser guidance','Water')`,
          );
        const base = `/discussions/${kind}/${ref}`;
        const root = await f.call(
          "POST",
          `${base}/comments`,
          { body: "I can help keep this route accessible." },
          owner,
        );
        assert.equal(root.status, 201, root.response.body);
        const id = root.body.data.id;
        const reply = await f.call(
          "POST",
          `${base}/comments`,
          { body: "I can also share the equipment checklist.", parentId: id },
          owner,
        );
        assert.equal(reply.status, 201, reply.response.body);
        const [thread] = await f.db.execute(
          sql`SELECT thread_id FROM discussion_comments WHERE id=${id}`,
        );
        await f.db.execute(
          sql`INSERT INTO discussion_comments(thread_id,author_id,parent_id,body) SELECT ${thread.thread_id},${`photo-${kind}@example.test`},${id},'More preparation details for this activity.' FROM generate_series(1,5)`,
        );
        for (const cookie of [undefined, reader]) {
          const page = (await f.call("GET", base, undefined, cookie)).body.data;
          assert.equal(page.comments[0].author.avatarUrl, `/media/${photo}`);
          assert.equal(page.comments[0].author.publicId, null);
          assert.equal(page.comments[0].replies.length, 5);
          assert.ok(
            page.comments[0].replies.every(
              (r: { author: { avatarUrl: string; publicId: null } }) =>
                r.author.avatarUrl === `/media/${photo}` && r.author.publicId === null,
            ),
          );
          const rest = (
            await f.call(
              "GET",
              `${base}/comments/${id}/replies?after=${reply.body.data.id}`,
              undefined,
              cookie,
            )
          ).body.data.replies;
          assert.equal(rest.length, 5);
          assert.ok(
            rest.every(
              (r: { author: { avatarUrl: string; publicId: null } }) =>
                r.author.avatarUrl === `/media/${photo}` && r.author.publicId === null,
            ),
          );
          assert.equal(await imageStatus(photo, cookie), 200);
          assert.equal(
            (await f.call("GET", `/people/${account.profile.publicId}`, undefined, cookie)).status,
            404,
          );
          assert.ok(!JSON.stringify(page).includes(`photo-${kind}@example.test`));
          assert.ok(!JSON.stringify(page).includes('"bio"'));
        }
        // The access decision is identical for private object storage; the ordinary
        // media route can then generate its short-lived download URL.
        await f.db.execute(sql`UPDATE media SET provider='r2' WHERE key=${photo}`);
        assert.deepEqual(await readableMedia(f.db, photo, ""), {
          mime: "image/jpeg",
          provider: "r2",
          variant_version: 1,
        });
        await f.db.execute(sql`UPDATE media SET provider='local' WHERE key=${photo}`);
        await f.db.execute(
          sql`UPDATE discussion_comments SET state='hidden' WHERE thread_id=${thread.thread_id}`,
        );
        assert.equal(
          await imageStatus(photo),
          404,
          "Hidden comments cannot publish a private photo",
        );
        assert.equal((await f.call("GET", base)).body.data.comments[0].author, null);
        assert.equal(await imageStatus(photo, owner), 200);
        await f.db.execute(
          sql`UPDATE discussion_comments SET state='removed' WHERE thread_id=${thread.thread_id}`,
        );
        assert.equal(await imageStatus(photo, reader), 404);
        await f.db.execute(
          sql`UPDATE discussion_comments SET state='visible' WHERE thread_id=${thread.thread_id}`,
        );
        if (kind === "issue")
          await f.db.execute(sql`UPDATE issues SET publication_status='review' WHERE slug=${ref}`);
        else
          await f.db.execute(
            sql`UPDATE discussion_threads SET ref='unavailable-target' WHERE id=${thread.thread_id}`,
          );
        if (kind === "issue") assert.equal((await f.call("GET", base)).status, 404);
        else assert.equal((await f.call("GET", base)).body.data.comments.length, 0);
        assert.equal(
          await imageStatus(photo),
          404,
          "Inaccessible parent discussions cannot publish a private photo",
        );
        if (kind === "issue")
          await f.db.execute(
            sql`UPDATE issues SET publication_status='published' WHERE slug=${ref}`,
          );
        else
          await f.db.execute(
            sql`UPDATE discussion_threads SET ref=${ref} WHERE id=${thread.thread_id}`,
          );
        assert.equal(await imageStatus(photo), 200);
        const replacement = await f.uploadImage(owner);
        assert.equal(
          (
            await f.call(
              "PATCH",
              "/me/profile/photo",
              { avatar: replacement, expectedAvatar: photo },
              owner,
            )
          ).status,
          200,
        );
        assert.equal(
          (await f.call("GET", base)).body.data.comments[0].author.avatarUrl,
          `/media/${replacement}`,
        );
        assert.equal(await imageStatus(photo), 404, "A comment exposes only the current photo");
        assert.equal(await imageStatus(replacement), 200);
        assert.equal(
          (
            await f.call(
              "PATCH",
              "/me/profile/photo",
              { avatar: "", expectedAvatar: replacement },
              owner,
            )
          ).status,
          200,
        );
        assert.equal((await f.call("GET", base)).body.data.comments[0].author.avatarUrl, null);
        assert.equal(await imageStatus(replacement), 404);
      });
    await t.test("read-only comment presentation uses the same photo privacy rule", async () => {
      const owner = await f.login("historic-author@example.test"),
        photo = await f.uploadImage(owner);
      await f.call("PATCH", "/me/profile/photo", { avatar: photo, expectedAvatar: "" }, owner);
      await f.db.execute(
        sql`INSERT INTO platform_settings(key,value,updated_by) VALUES('demo_data','{"version":1,"enabled":true}','test')`,
      );
      const [issue] = await f.db.execute(
        sql`INSERT INTO issues(slug,title,summary,category,severity,status,neighbourhood,address,lat,lng,photo_url,reporter_name,publication_status,demo) VALUES('uk-demo-v1-photo-example','A walkway','An example walkway','waste','low','reported','Central','Main street',18.52,73.85,'','Neighbour','published',true) RETURNING id`,
      );
      const [thread] = await f.db.execute(
        sql`INSERT INTO discussion_threads(kind,ref,issue_id,locked) VALUES('issue','uk-demo-v1-photo-example',${issue.id},true) RETURNING id`,
      );
      await f.db.execute(
        sql`INSERT INTO discussion_comments(thread_id,author_id,body) VALUES(${thread.id},'historic-author@example.test','A visible comment in the discussion.')`,
      );
      const page = await f.call("GET", "/demo/discussions/issue/uk-demo-v1-photo-example");
      assert.equal(page.status, 200, page.response.body);
      assert.equal(page.body.data.comments[0].avatarUrl, `/media/${photo}`);
      assert.equal(page.body.data.comments[0].profile, null);
      assert.equal(await imageStatus(photo, reader), 200);
      await f.db.execute(
        sql`UPDATE platform_settings SET value='{"version":1,"enabled":false}' WHERE key='demo_data'`,
      );
      assert.equal(await imageStatus(photo, reader), 200);
    });
  },
);
