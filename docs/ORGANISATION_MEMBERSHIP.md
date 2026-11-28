# Organisation invitations and join requests

Membership requires consent. Pending invitations and join requests never grant workspace access, private links or management permissions. Existing members and seed records are not rewritten.

## Contract

All routes below use the authenticated session and private, non-cacheable responses. Browser clients reach them through `/backend`. UUIDs identify records; they are not bearer credentials. An invitation can only be accepted or declined by the signed-in account with its intended, verified email. The recipient can create an account after being invited.

| Route                                                 | Permission and behavior                                                                                                                                                              |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `GET /memberships`                                    | Own first 100 invitations and requests, pending first, with independent cursors and totals.                                                                                          |
| `GET /memberships/:kind`                              | Own `invitations` or `requests`; `limit` 1 to 100 (default 25), optional opaque `before` cursor. Independent bounded pages, pending first.                                           |
| `GET /organisations/:slug/membership`                 | Own membership, active invitation and pending join request.                                                                                                                          |
| `GET /workspace/:slug/membership`                     | Owner only; pending invitations and join requests.                                                                                                                                   |
| `GET /workspace/:slug/team`                           | Current members only; one consistent response with role, members, revision and volunteers. Pending invitations and requests are included only for the owner.                         |
| `POST /organisations/:slug/invitations`               | Owner only; `{email, role: member or admin}`. Expires after seven days; maximum 100 pending and 30 new invitations per day per organisation.                                         |
| `POST /organisation-invitations/:id/respond`          | Intended recipient only; `{action: accept or decline}`. Acceptance grants only the invited role.                                                                                     |
| `POST /organisations/:slug/invitations/:id/revoke`    | Current owner only; cancels a pending invitation.                                                                                                                                    |
| `POST /organisations/:slug/join-requests`             | Any signed-in non-member; `{message?: string}` of at most 500 characters. No selectable role. At most one pending request per organisation; maximum 10 requests per account per day. |
| `POST /organisations/:slug/join-requests/:id/respond` | `{action: approve or decline}` by current owner; `{action: withdraw}` by applicant. Approval grants member access only.                                                              |
| `POST /organisations/:slug/members`                   | Owner-only role change for an existing member; `{member: public UUID, role: member or admin, expectedRevision}`. Cannot add members or change the owner.                             |

Repeated completed decisions are idempotent; incompatible or stale decisions return 409. Expired invitations cannot be accepted. New invitations may be issued after expiry/revocation/decline. Applications may be reissued after a decision or withdrawal, subject to limits. Accepting an invitation or approving an application closes the matching pending proposal on the other path. Existing roles are never overwritten by stale proposals.

All membership transitions lock the organisation row before checking current ownership and writing. Ownership transfer, removal and role changes share that lock. Managers, ordinary members and platform administrators cannot approve membership unless they are also the organisation owner. Mission volunteering remains separate.

## Notifications and email

Creation, decisions and cancellation create notifications within the same database transaction as the change. Owners receive applications and invitation responses; applicants receive decisions; invitation recipients receive invitations and cancellation. Links lead to the protected memberships screen or the owner's Team section. Ordinary notification email preferences apply. An invitation to an email without an account is explicitly queued as a transactional invitation; accepting still requires signing in with that email. Delivery checks that the invitation remains pending and unexpired, and uses the existing leased, retryable email outbox. No invitation token or private account data is included in public responses.

## UI

Organisation profiles offer Request to join, pending request withdrawal, or workspace access for members. Your activity links to Invitations & requests. Organisation Team contains invitation creation, pending invitations, owner review of requests, existing member role controls and separate volunteer registrations. Error feedback uses the shared accessible form controls.

The inbox has independent Previous/Next controls for invitations and requests. Cursors retain microsecond timestamp precision and the UUID tie-breaker, validate their list kind and always retain the authenticated account filter. Each page refreshes on focus, visibility return or reconnect without repeatedly polling historical pages.

Workspace organisation and section selection follow the URL, including shortcuts and browser navigation. Team loads one server response containing its members, revision and owner-only pending proposals under a shared organisation lock. The active Team screen refreshes every 20 seconds while visible, on focus/reconnect and when returning from another retained section. Background refresh keeps editable controls usable; inactive sections and hidden pages do not poll. Pending proposal details remain unavailable to ordinary members and managers.

## Verification

Isolated API tests cover consent, recipient matching, owner permissions, manager/member/admin denial, expiration, concurrent decisions, role safety, limits, notifications and email delivery. The actual journal-based migrator and schema readiness checks include the additive migration. Tests use disposable `uk_test_*` schemas and loopback mail only.
