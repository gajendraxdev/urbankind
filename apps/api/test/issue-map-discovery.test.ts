import test from "node:test";
import assert from "node:assert/strict";
import { sql } from "drizzle-orm";
import { civicFixture } from "./helpers/fixture.ts";

test(
  "map coverage includes resolutions beyond list and Home limits with identical public filters",
  { timeout: 90000 },
  async (t) => {
    const f = await civicFixture(t);
    await f.db
      .execute(sql`INSERT INTO issues(slug,title,summary,category,severity,status,neighbourhood,address,lat,lng,city_slug,photo_url,reporter_name,publication_status,created_at)
    SELECT 'map-report-'||n,'Shared garden report '||n,'A synthetic report for map coverage.',CASE WHEN n=1 THEN 'roads' ELSE 'waste' END,'low',CASE WHEN n=1 THEN 'verified_resolved' ELSE 'reported' END,'Review area',CASE WHEN n=1 THEN '50% alley' ELSE 'Shared garden' END,18.52,73.85,'pune','/media/bags.jpg','Test neighbour','published',now()-interval '1 day' FROM generate_series(1,65) n`);
    await f.db
      .execute(sql`INSERT INTO issues(slug,title,summary,category,severity,status,neighbourhood,address,lat,lng,city_slug,photo_url,reporter_name,publication_status)
    VALUES('map-private','Unpublished report','Private synthetic report.','roads','low','verified_resolved','Review area','50% alley',18.52,73.85,'pune','/media/bags.jpg','Test neighbour','review'),
    ('map-mumbai','Mumbai resolution','Another community resolution.','waste','low','verified_resolved','Review area','Shared garden',19.07,72.87,'mumbai','/media/bags.jpg','Test neighbour','published'),
    ('map-invalid-location','Invalid coordinates','Synthetic report without valid map coordinates.','waste','low','reported','Review area','Shared garden',999,73.85,'pune','/media/bags.jpg','Test neighbour','published')`);
    const read = async (suffix = "") => {
      const response = await f.call("GET", `/issues/map?city=pune${suffix}`);
      assert.equal(response.status, 200, response.response.body);
      return response.body.data;
    };
    const list = (await f.call("GET", "/issues?city=pune")).body.data;
    const home = (await f.call("GET", "/home?city=pune")).body.data;
    assert.ok(!list.issues.some((issue: { slug: string }) => issue.slug === "map-report-1"));
    assert.ok(
      ![home.featured, ...home.issues].some(
        (issue: { slug: string }) => issue.slug === "map-report-1",
      ),
    );
    const map = await read();
    assert.equal(map.total, 65);
    assert.equal(map.issues.length, 65);
    assert.equal(map.truncated, false);
    assert.ok(map.issues.some((issue: { slug: string }) => issue.slug === "map-report-1"));
    assert.ok(
      map.issues.every(
        (issue: { city: string; publicationStatus: string }) =>
          issue.city === "pune" && issue.publicationStatus === "published",
      ),
    );
    for (const suffix of ["&state=resolved", "&category=roads", "&q=50%25"])
      assert.deepEqual(
        (await read(suffix)).issues.map((issue: { slug: string }) => issue.slug),
        ["map-report-1"],
      );
    assert.equal((await read("&state=open")).total, 64);
    assert.equal((await read("&q=Unpublished")).total, 0);
    assert.equal((await read("&scope=everywhere")).total, 66);
    const guest = (await f.call("GET", "/issues/map")).body.data;
    assert.equal(guest.total, 65);
    const member = await f.login("map-reader@example.test");
    assert.equal(
      (await f.call("GET", "/issues/map?city=pune", undefined, member)).body.data.total,
      65,
    );
    for (const suffix of [
      "category=invalid",
      "state=invalid",
      `q=${"a".repeat(201)}`,
      "city=missing",
    ])
      assert.equal((await f.call("GET", `/issues/map?${suffix}`)).status, 400);
  },
);

test(
  "bounded maps disclose sampling and retain older resolved reports among many open reports",
  { timeout: 90000 },
  async (t) => {
    const f = await civicFixture(t);
    await f.db
      .execute(sql`INSERT INTO issues(slug,title,summary,category,severity,status,neighbourhood,address,lat,lng,city_slug,photo_url,reporter_name,publication_status,created_at)
    SELECT 'map-cap-'||n,'Map capacity report '||n,'A synthetic map capacity report.','waste','low',CASE WHEN n=1 THEN 'verified_resolved' ELSE 'reported' END,'Central','Shared garden',18.52,73.85,'pune','/media/bags.jpg','Test neighbour','published',now()-n*interval '1 minute' FROM generate_series(1,1065) n`);
    await f.db.execute(
      sql`UPDATE issues SET created_at=now()-interval '2 years' WHERE slug='map-cap-1'`,
    );
    const response = await f.call("GET", "/issues/map?city=pune");
    assert.equal(response.status, 200, response.response.body);
    const data = response.body.data;
    assert.equal(data.total, 1065);
    assert.equal(data.limit, 1000);
    assert.equal(data.issues.length, 1000);
    assert.equal(new Set(data.issues.map((issue: { slug: string }) => issue.slug)).size, 1000);
    assert.equal(data.truncated, true);
    assert.ok(data.issues.some((issue: { slug: string }) => issue.slug === "map-cap-1"));
    const resolved = (await f.call("GET", "/issues/map?city=pune&state=resolved")).body.data;
    assert.equal(resolved.total, 1);
    assert.equal(resolved.truncated, false);
  },
);
