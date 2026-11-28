import assert from "node:assert/strict";
import type { civicFixture } from "./fixture.ts";

/** Exercise the same consent flow when another suite needs an existing team member. */
export async function inviteMember(
  call: Awaited<ReturnType<typeof civicFixture>>["call"],
  slug: string,
  email: string,
  role: string,
  owner: string,
  recipient: string,
) {
  const invited = await call("POST", `/organisations/${slug}/invitations`, { email, role }, owner);
  assert.equal(invited.status, 201, invited.response.body);
  const accepted = await call(
    "POST",
    `/organisation-invitations/${invited.body.data.id}/respond`,
    { action: "accept" },
    recipient,
  );
  assert.equal(accepted.status, 200, accepted.response.body);
}
