import test from "node:test";
import assert from "node:assert/strict";
import { sql } from "drizzle-orm";
import { civicFixture } from "./helpers/fixture.ts";
import { inviteMember } from "./helpers/membership.ts";

type Fixture = Awaited<ReturnType<typeof civicFixture>>;
async function organisation(f: Fixture, cookie: string) {
  const r = await f.call(
    "POST",
    "/organisations",
    {
      name: "Operational garden collective",
      kind: "collective",
      summary: "Neighbours caring for shared public gardens.",
      about:
        "A disposable collective for testing operational permissions and lifecycle transitions.",
      focus: "Gardens",
      city: "pune",
      neighbourhood: "Central",
      website: "",
      cover: "",
    },
    cookie,
  );
  assert.equal(r.status, 201, r.response.body);
  return r.body.data.slug as string;
}
async function mission(f: Fixture, cookie: string, org: string) {
  const r = await f.call(
    "POST",
    "/missions",
    {
      organisation: org,
      title: "A community garden morning",
      summary: "Neighbours meet to care for our public garden.",
      startsAt: new Date(Date.now() + 86400000).toISOString(),
      goal: 2,
      neighbourhood: "Central",
      address: "Community garden entrance",
      lat: 18.52,
      lng: 73.85,
      safety: "Wear gloves and follow organiser instructions.",
      bring: "Gloves",
      photo: "",
    },
    cookie,
  );
  assert.equal(r.status, 201, r.response.body);
  return r.body.data.slug as string;
}
test("seeded reports use normal ownership, evidence and independent resolution workflows", async (t) => {
  const f = await civicFixture(t),
    owner = await f.login("seed-owner@example.test"),
    other = await f.login("seed-other@example.test"),
    org = await organisation(f, owner),
    photo = await f.uploadImage(owner);
  await f.db.execute(sql`UPDATE organisations SET demo=true WHERE slug=${org}`);
  await f.db.execute(
    sql`INSERT INTO issues(slug,title,summary,category,severity,status,neighbourhood,address,lat,lng,photo_url,reporter_name,publication_status,demo) VALUES('uk-demo-v1-workflow','Garden report','A garden needs attention. (Demo)','parks','low','reported','Central','Garden entrance',18.52,73.85,'/media/park.jpg','Neighbour','published',true)`,
  );
  assert.equal(
    (await f.call("POST", "/issues/uk-demo-v1-workflow/adopt", { organisation: org }, other))
      .status,
    403,
  );
  assert.equal(
    (await f.call("POST", "/issues/uk-demo-v1-workflow/adopt", { organisation: org }, owner))
      .status,
    200,
  );
  const create = await f.call(
    "POST",
    "/missions",
    {
      organisation: org,
      issue: "uk-demo-v1-workflow",
      title: "Care for the community garden",
      summary: "Neighbours meet to care for the garden.",
      startsAt: new Date(Date.now() + 86400000).toISOString(),
      goal: 2,
      neighbourhood: "Central",
      address: "Garden entrance",
      lat: 18.52,
      lng: 73.85,
      safety: "Follow organiser instructions.",
      photo: "",
    },
    owner,
  );
  assert.equal(create.status, 201, create.response.body);
  assert.equal(
    (await f.call("POST", "/missions/join", { slug: create.body.data.slug }, other)).status,
    200,
  );
  assert.equal(
    (
      await f.call(
        "POST",
        "/issues/uk-demo-v1-workflow/completion",
        { organisation: org, photo, note: "Work is complete and the route is clear." },
        other,
      )
    ).status,
    403,
  );
  const completion = await f.call(
    "POST",
    "/issues/uk-demo-v1-workflow/completion",
    { organisation: org, photo, note: "Work is complete and the route is clear." },
    owner,
  );
  assert.equal(completion.status, 200, completion.response.body);
  assert.equal(
    (
      await f.call(
        "POST",
        "/issues/uk-demo-v1-workflow/verify",
        { note: "I checked my own completion work." },
        owner,
      )
    ).status,
    403,
  );
  const verified = await f.call(
    "POST",
    "/issues/uk-demo-v1-workflow/verify",
    { note: "I independently checked the submitted completion evidence." },
    other,
  );
  assert.equal(verified.status, 200, verified.response.body);
  const data = (await f.call("GET", "/home")).body.data;
  assert.equal(data.stats.issues, 1);
  assert.equal(data.stats.resolved, 1);
  assert.equal(data.stats.volunteers, 1);
  assert.equal(data.stats.organisations, 0);
  const record = (
    await f.db.execute(sql`SELECT demo,summary FROM issues WHERE slug='uk-demo-v1-workflow'`)
  )[0];
  assert.equal(record.demo, true);
  assert.equal(record.summary, "A garden needs attention. (Demo)");
});
test("report reviews page beyond 100, include all provenance and preserve oldest-first order", async (t) => {
  const f = await civicFixture(t),
    admin = await f.login("profile-admin@example.test"),
    citizen = await f.login("review-neighbour@example.test");
  await f.db.execute(
    sql`INSERT INTO issues(slug,title,summary,category,severity,status,neighbourhood,address,lat,lng,photo_url,reporter_name,publication_status,demo) SELECT 'queued-'||n,'Pending garden report','A report awaiting publication review.','parks','low','reported','Central','Garden entrance',18.52,73.85,'','Neighbour',CASE WHEN n<=105 THEN 'review' ELSE 'published' END,n=106 FROM generate_series(1,130) n`,
  );
  assert.equal((await f.call("GET", "/admin/report-reviews")).status, 401);
  assert.equal((await f.call("GET", "/admin/report-reviews", undefined, citizen)).status, 403);
  let after: number | null = null;
  const slugs: string[] = [];
  do {
    const r = await f.call(
      "GET",
      `/admin/report-reviews?limit=20${after ? `&after=${after}` : ""}`,
      undefined,
      admin,
    );
    assert.equal(r.status, 200, r.response.body);
    assert.equal(r.body.data.total, 105);
    slugs.push(...r.body.data.issues.map((i: { slug: string }) => i.slug));
    after = r.body.data.nextCursor;
  } while (after);
  assert.equal(slugs.length, 105);
  assert.equal(new Set(slugs).size, 105);
  assert.equal(slugs[0], "queued-1");
  assert.equal(slugs.at(-1), "queued-105");
  assert.equal(
    (await f.call("GET", "/admin/report-reviews?limit=51", undefined, admin)).status,
    400,
  );
});
test("team access can be revoked, members can leave, ownership transfer is serialised", async (t) => {
  const f = await civicFixture(t),
    owner = await f.login("team-owner@example.test"),
    manager = await f.login("team-manager@example.test"),
    member = await f.login("team-member@example.test"),
    org = await organisation(f, owner);
  for (const [email, role] of [
    ["team-manager@example.test", "admin"],
    ["team-member@example.test", "member"],
  ])
    await inviteMember(f.call, org, email, role, owner, role === "admin" ? manager : member);
  const page = () => f.call("GET", `/workspace/${org}/team`, undefined, owner);
  const first = (await page()).body.data;
  const managerId = first.members.find((m: { role: string }) => m.role === "admin").id;
  assert.equal(
    (
      await f.call(
        "POST",
        `/organisations/${org}/team`,
        { action: "transfer", member: managerId, expectedRevision: first.revision },
        manager,
      )
    ).status,
    403,
  );
  assert.equal(
    (
      await f.call(
        "POST",
        `/organisations/${org}/team`,
        { action: "leave", expectedRevision: first.revision },
        owner,
      )
    ).status,
    409,
  );
  assert.equal(
    (
      await f.call(
        "POST",
        `/organisations/${org}/team`,
        { action: "transfer", member: managerId, expectedRevision: 1 },
        owner,
      )
    ).status,
    409,
  );
  assert.equal(
    (
      await f.call(
        "POST",
        `/organisations/${org}/team`,
        { action: "transfer", member: managerId, expectedRevision: first.revision },
        owner,
      )
    ).status,
    200,
  );
  assert.equal(
    (
      await f.call(
        "POST",
        `/organisations/${org}/members`,
        {
          member: first.members.find((m: { role: string }) => m.role === "member").id,
          role: "admin",
          expectedRevision: first.revision,
        },
        owner,
      )
    ).status,
    403,
  );
  const current = (await f.call("GET", `/workspace/${org}/team`, undefined, manager)).body.data;
  const oldOwner = current.members.find((m: { role: string; id: string }) => m.role === "admin");
  assert.equal(
    (
      await f.call(
        "POST",
        `/organisations/${org}/team`,
        { action: "remove", member: oldOwner.id, expectedRevision: current.revision },
        manager,
      )
    ).status,
    200,
  );
  assert.equal((await f.call("GET", `/workspace/${org}/profile`, undefined, owner)).status, 403);
  const mine = (await f.call("GET", `/workspace/${org}/team`, undefined, member)).body.data;
  assert.equal(
    (
      await f.call(
        "POST",
        `/organisations/${org}/team`,
        { action: "leave", expectedRevision: mine.revision },
        member,
      )
    ).status,
    200,
  );
  assert.equal((await f.call("GET", `/workspace/${org}/team`, undefined, member)).status, 403);
});
test("missions support withdrawal, rescheduling, cancellation and independent event completion", async (t) => {
  const f = await civicFixture(t),
    owner = await f.login("mission-manager@example.test"),
    a = await f.login("mission-a@example.test"),
    b = await f.login("mission-b@example.test"),
    org = await organisation(f, owner),
    slug = await mission(f, owner, org);
  for (const cookie of [a, b])
    assert.equal((await f.call("POST", "/missions/join", { slug }, cookie)).status, 200);
  const edit = {
    action: "edit",
    expectedRevision: 1,
    note: "The organiser updated the meeting schedule.",
    startsAt: new Date(Date.now() + 172800000).toISOString(),
    goal: 1,
  };
  assert.equal((await f.call("POST", `/missions/${slug}/manage`, edit, a)).status, 403);
  assert.equal((await f.call("POST", `/missions/${slug}/manage`, edit, owner)).status, 409);
  assert.equal((await f.call("POST", `/missions/${slug}/withdraw`, {}, b)).status, 200);
  assert.equal((await f.call("POST", `/missions/${slug}/manage`, edit, owner)).status, 200);
  assert.equal((await f.call("POST", `/missions/${slug}/manage`, edit, owner)).status, 409);
  const cancelled = await f.call(
    "POST",
    `/missions/${slug}/manage`,
    {
      action: "cancel",
      expectedRevision: 2,
      note: "The event is cancelled because the park is closed.",
    },
    owner,
  );
  assert.equal(cancelled.status, 200, cancelled.response.body);
  assert.equal((await f.call("POST", "/missions/join", { slug }, b)).status, 409);
  const notices = (await f.call("GET", "/notifications", undefined, a)).body.data.notifications;
  assert.ok(notices.some((n: { title: string }) => n.title.includes("cancelled")));
  const independent = await mission(f, owner, org),
    photo = await f.uploadImage(owner);
  const complete = {
    action: "complete",
    expectedRevision: 1,
    note: "Neighbours completed the garden activity together.",
    photo,
  };
  assert.equal(
    (await f.call("POST", `/missions/${independent}/manage`, complete, owner)).status,
    409,
  );
  await f.db.execute(
    sql`UPDATE missions SET starts_at=now()-interval '1 hour' WHERE slug=${independent}`,
  );
  assert.equal(
    (await f.call("POST", `/missions/${independent}/manage`, complete, owner)).status,
    200,
  );
  assert.equal(
    (await f.call("GET", `/missions/${independent}`)).body.data.mission.status,
    "completed",
  );
  const image = await f.app.inject({ method: "GET", url: `/media/${photo}` });
  assert.equal(image.statusCode, 200);
});
test("pledges can be amended and withdrawn, delivery is organiser-only, closed requests reject new pledges", async (t) => {
  const f = await civicFixture(t),
    owner = await f.login("resource-owner@example.test"),
    donor = await f.login("resource-donor@example.test"),
    other = await f.login("resource-other@example.test"),
    org = await organisation(f, owner);
  assert.equal(
    (
      await f.call(
        "POST",
        "/resource-requests",
        {
          organisation: org,
          kind: "resources",
          title: "Gloves for the garden",
          description: "We need gloves for our neighbourhood garden activity.",
          quantity: 5,
          unit: "pairs",
        },
        owner,
      )
    ).status,
    201,
  );
  const id = (await f.call("GET", `/workspace/${org}/resources`, undefined, owner)).body.data
    .requests[0].id;
  const pledge = { quantity: 3, note: "I can bring gloves to the garden entrance." };
  assert.equal(
    (await f.call("POST", `/resource-requests/${id}/pledge`, pledge, donor)).status,
    201,
  );
  assert.equal(
    (await f.call("POST", `/resource-requests/${id}/pledge`, pledge, donor)).status,
    409,
  );
  assert.equal(
    (
      await f.call(
        "PATCH",
        `/resource-requests/${id}/pledge`,
        { action: "amend", quantity: 6, note: pledge.note, expectedRevision: 1 },
        donor,
      )
    ).status,
    409,
  );
  assert.equal(
    (
      await f.call(
        "PATCH",
        `/resource-requests/${id}/pledge`,
        { action: "amend", quantity: 2, note: pledge.note, expectedRevision: 1 },
        donor,
      )
    ).status,
    200,
  );
  assert.equal(
    (
      await f.call(
        "PATCH",
        `/resource-requests/${id}/pledge`,
        { action: "withdraw", expectedRevision: 1 },
        donor,
      )
    ).status,
    409,
  );
  assert.equal(
    (
      await f.call(
        "PATCH",
        `/resource-requests/${id}/pledge`,
        { action: "withdraw", expectedRevision: 2 },
        donor,
      )
    ).status,
    200,
  );
  assert.equal((await f.call("GET", "/resource-requests")).body.data.requests[0].pledged, 0);
  assert.equal(
    (await f.call("POST", `/resource-requests/${id}/pledge`, pledge, donor)).status,
    201,
  );
  const info = (await f.call("GET", `/workspace/${org}/resources`, undefined, owner)).body.data
    .pledges[0];
  const deliver = {
    action: "deliver",
    member: info.member,
    expectedRevision: info.revision,
    note: "Three pairs of gloves were received at the meeting point.",
  };
  assert.equal(
    (await f.call("POST", `/resource-requests/${id}/manage`, deliver, other)).status,
    403,
  );
  assert.equal(
    (await f.call("POST", `/resource-requests/${id}/manage`, deliver, owner)).status,
    200,
  );
  assert.equal(
    (
      await f.call(
        "PATCH",
        `/resource-requests/${id}/pledge`,
        { action: "withdraw", expectedRevision: info.revision + 1 },
        donor,
      )
    ).status,
    409,
  );
  assert.equal(
    (
      await f.call(
        "POST",
        `/resource-requests/${id}/manage`,
        {
          action: "close",
          expectedRevision: 1,
          note: "The request is now closed by the organiser.",
        },
        owner,
      )
    ).status,
    200,
  );
  assert.equal(
    (await f.call("POST", `/resource-requests/${id}/pledge`, { ...pledge, quantity: 1 }, other))
      .status,
    409,
  );
});
test("privacy requests stay private, reject duplicates and require revisioned admin decisions", async (t) => {
  const f = await civicFixture(t),
    user = await f.login("privacy-neighbour@example.test"),
    other = await f.login("privacy-other@example.test"),
    admin = await f.login("profile-admin@example.test");
  const request = { kind: "export", note: "Please provide a copy of my account information." };
  assert.equal((await f.call("POST", "/me/privacy-requests", request)).status, 401);
  const concurrent = await Promise.all([
    f.call("POST", "/me/privacy-requests", request, user),
    f.call("POST", "/me/privacy-requests", request, user),
  ]);
  assert.deepEqual(concurrent.map((r) => r.status).sort(), [201, 409]);
  assert.equal(
    (await f.call("GET", "/me/privacy-requests", undefined, other)).body.data.requests.length,
    0,
  );
  assert.equal((await f.call("GET", "/admin/privacy-requests", undefined, other)).status, 403);
  const item = (await f.call("GET", "/admin/privacy-requests", undefined, admin)).body.data
    .requests[0];
  assert.equal(JSON.stringify(item).includes("privacy-neighbour@example.test"), false);
  const decision = {
    status: "in_progress",
    response: "Your request has been received and is being processed.",
    expectedRevision: 1,
  };
  assert.equal(
    (await f.call("POST", `/admin/privacy-requests/${item.id}`, decision, admin)).status,
    200,
  );
  assert.equal(
    (await f.call("POST", `/admin/privacy-requests/${item.id}`, decision, admin)).status,
    409,
  );
  const updated = (await f.call("GET", "/me/privacy-requests", undefined, user)).body.data
    .requests[0];
  assert.equal(updated.status, "in_progress");
  assert.equal(updated.response, decision.response);
  assert.equal((await f.call("GET", "/ready")).status, 200);
  await f.db.execute(
    sql`ALTER TABLE issues RENAME COLUMN publication_status TO old_publication_status`,
  );
  const unavailable = await f.call("GET", "/ready");
  assert.equal(unavailable.status, 503);
  assert.equal(unavailable.response.body.includes("old_publication_status"), false);
});
