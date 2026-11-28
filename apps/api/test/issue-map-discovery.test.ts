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
    assert.deepEqual(
      Object.keys(map.issues[0]).sort(),
      [
        "slug",
        "title",
        "category",
        "categoryLabel",
        "severity",
        "status",
        "statusLabel",
        "neighbourhood",
        "lat",
        "lng",
        "photo",
        "city",
        "publicationStatus",
      ].sort(),
    );
    assert.deepEqual(map.bounds, { south: 18.52, west: 73.85, north: 18.52, east: 73.85 });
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
    assert.equal(data.limit, 200);
    assert.equal(data.issues.length, 200);
    assert.equal(new Set(data.issues.map((issue: { slug: string }) => issue.slug)).size, 200);
    assert.equal(data.truncated, true);
    assert.ok(data.issues.some((issue: { slug: string }) => issue.slug === "map-cap-1"));
    const resolved = (await f.call("GET", "/issues/map?city=pune&state=resolved")).body.data;
    assert.equal(resolved.total, 1);
    assert.equal(resolved.truncated, false);
  },
);

test(
  "map viewport bounds constrain public pins and support antimeridian crossing",
  { timeout: 90000 },
  async (t) => {
    const f = await civicFixture(t);
    await f.db
      .execute(sql`INSERT INTO issues(slug,title,summary,category,severity,status,neighbourhood,address,lat,lng,city_slug,photo_url,reporter_name,publication_status)
    VALUES('viewport-local','Local public report','Visible in the local map viewport.','waste','low','reported','Central','Shared garden',18.52,73.85,'pune','/media/bags.jpg','Neighbour','published'),
    ('viewport-away','Outside viewport report','Outside the requested viewport.','waste','low','verified_resolved','Central','Shared garden',19.1,72.8,'mumbai','/media/bags.jpg','Neighbour','published'),
    ('viewport-east','East dateline report','Visible across the dateline.','parks','low','verified_resolved','Central','Shared garden',0,179.5,'pune','/media/bags.jpg','Neighbour','published'),
    ('viewport-west','West dateline report','Visible across the dateline.','waste','low','reported','Central','Shared garden',0,-179.5,'pune','/media/bags.jpg','Neighbour','published'),
    ('viewport-private','Hidden dateline report','Unpublished map point.','waste','low','reported','Central','Shared garden',0,179.5,'pune','/media/bags.jpg','Neighbour','review')`);
    const read = async (suffix: string) => f.call("GET", `/issues/map?scope=everywhere&${suffix}`);
    const local = await read("south=18&north=19&west=73&east=74");
    assert.equal(local.status, 200, local.response.body);
    assert.equal(local.body.data.total, 1);
    assert.equal(local.body.data.issues[0].slug, "viewport-local");
    const crossing = await read("south=-1&north=1&west=170&east=-170");
    assert.equal(crossing.status, 200, crossing.response.body);
    assert.equal(crossing.body.data.total, 2);
    assert.deepEqual(crossing.body.data.issues.map((i: { slug: string }) => i.slug).sort(), [
      "viewport-east",
      "viewport-west",
    ]);
    assert.equal(
      (await read("south=-1&north=1&west=170&east=-170&state=resolved")).body.data.total,
      1,
    );
    assert.equal((await read("south=40&north=41&west=10&east=11")).body.data.bounds, null);
    for (const suffix of [
      "south=0",
      "south=2&north=1&west=1&east=2",
      "south=-91&north=1&west=1&east=2",
      "south=0&north=1&west=-181&east=2",
      "south=NaN&north=1&west=1&east=2",
      "south=0&north=Infinity&west=1&east=2",
    ])
      assert.equal((await read(suffix)).status, 400, suffix);
  },
);
