import test from "node:test";
import assert from "node:assert/strict";
import { sql } from "drizzle-orm";
import { civicFixture } from "./helpers/fixture.ts";

test(
  "discovery filters all published reports before cursor pagination and honours global home",
  { timeout: 90000 },
  async (t) => {
    const f = await civicFixture(t);
    await f.db
      .execute(sql`INSERT INTO issues(slug,title,summary,category,severity,status,neighbourhood,address,lat,lng,city_slug,photo_url,reporter_name,publication_status,created_at)
    SELECT 'discovery-review-'||n,'Community report '||n,'A synthetic issue for discovery regression coverage.',CASE WHEN n=1 THEN 'roads' ELSE 'waste' END,'low',CASE WHEN n=1 THEN 'verified_resolved' ELSE 'reported' END,'Review area',CASE WHEN n=1 THEN 'Distinct Side Street' WHEN n=2 THEN '50% alley' ELSE 'Community park' END,18.52,73.85,'pune','/media/bags.jpg','Test neighbour','published',now()-interval '1 day' FROM generate_series(1,65) n`);
    await f.db
      .execute(sql`INSERT INTO issues(slug,title,summary,category,severity,status,neighbourhood,address,lat,lng,city_slug,photo_url,reporter_name,publication_status)
    VALUES('discovery-private','Private unpublished title','A private submission must never enter discovery.','roads','low','reported','Review area','Distinct Side Street',18.52,73.85,'pune','/media/bags.jpg','Test neighbour','review')`);
    const read = async (suffix = "") => {
      const result = await f.call("GET", `/issues?city=pune&limit=50${suffix}`);
      assert.equal(result.status, 200, result.response.body);
      return result.body.data;
    };
    const first = await read();
    assert.equal(first.issues.length, 50);
    assert.equal(first.total, 65);
    assert.ok(first.nextCursor);
    assert.ok(!first.issues.some((issue: { slug: string }) => issue.slug === "discovery-review-1"));
    for (const filter of ["&category=roads", "&state=resolved", "&q=Distinct%20Side%20Street"]) {
      const filtered = await read(filter);
      assert.equal(filtered.total, 1);
      assert.equal(filtered.issues[0].slug, "discovery-review-1");
      assert.equal(filtered.nextCursor, null);
    }
    assert.equal((await read("&q=50%25")).total, 1);
    assert.equal((await read("&q=Private%20unpublished")).total, 0);
    await f.db
      .execute(sql`INSERT INTO issues(slug,title,summary,category,severity,status,neighbourhood,address,lat,lng,city_slug,photo_url,reporter_name,publication_status)
    VALUES('discovery-new','Newly published report','A new report arriving between cursor pages.','waste','low','reported','Review area','Community park',18.52,73.85,'pune','/media/bags.jpg','Test neighbour','published')`);
    const second = await read(`&before=${first.nextCursor}`);
    assert.equal(second.issues.length, 15);
    assert.equal(second.total, 66);
    assert.equal(second.nextCursor, null);
    const all = [...first.issues, ...second.issues];
    assert.equal(new Set(all.map((issue) => issue.slug)).size, 65);
    assert.ok(all.some((issue) => issue.slug === "discovery-review-1"));
    assert.ok(!all.some((issue) => issue.slug === "discovery-new"));
    await f.db
      .execute(sql`INSERT INTO issues(slug,title,summary,category,severity,status,neighbourhood,address,lat,lng,city_slug,photo_url,reporter_name,publication_status)
    VALUES('discovery-mumbai','Mumbai public report','A published report in another community.','waste','low','reported','Review area','Community park',19.07,72.87,'mumbai','/media/bags.jpg','Test neighbour','published')`);
    const cookie = await f.login("discovery-member@example.test");
    await f.call(
      "PATCH",
      "/me",
      { name: "Discovery Member", city: "bengaluru", role: "citizen" },
      cookie,
    );
    const global = (await f.call("GET", "/home?scope=everywhere", undefined, cookie)).body.data;
    assert.equal(global.city, "Everywhere");
    assert.equal(global.citySlug, null);
    assert.equal(global.stats.issues, 67);
    assert.equal(global.featured.city, "mumbai");
    assert.ok(global.issues.some((issue: { city: string }) => issue.city === "pune"));
    assert.equal((await f.call("GET", "/issues?category=invalid")).status, 400);
    assert.equal((await f.call("GET", "/issues?state=invalid")).status, 400);
    assert.equal((await f.call("GET", `/issues?q=${"a".repeat(201)}`)).status, 400);
  },
);
