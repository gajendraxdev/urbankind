# Community and authority contract

Visible public comments and replies include the author's current `avatarUrl` even when their
profile is private. The `publicId` and profile link remain null for private profiles, and
`GET /people/:publicId` still returns 404. Hidden/removed comments omit author identity.
The media endpoint permits the current photo while at least one visible comment belongs to
an accessible discussion; old or removed photos and photos referenced only by hidden comments
do not gain public access. Signed object-storage downloads keep their existing short expiry.

This phase adds public discussions on published issues, non-demo organisation updates and missions. Visitors read; authenticated people write. Replies have one level. Authors may edit or remove/restore their own visible/removed comments. Hidden content is unavailable publicly. Issue moderation belongs to platform admins; managers may moderate only their organisation's update/mission discussions. Locking stops new comments, edits and restoration, while authors may still remove their content. Moderation requires a reason and a current revision. Comments are plain text, paginated and rate-limited in the database. In-app reply notifications exclude self-notifications and respect a separate account preference.

- `GET /discussions/:kind/:ref?before=ID` returns pinned comments, a page of root comments, initial replies, viewer permissions, lock state and cursors. Kind is issue, post or mission; ref is a slug or post ID.
- `POST /discussions/:kind/:ref/comments` accepts body and optional parentId. `PATCH .../comments/:id` accepts body/expectedRevision; `POST .../comments/:id/remove|restore` accepts expectedRevision.
- `GET .../comments/:id/replies?after=ID` pages replies. `POST .../comments/:id/moderate` accepts hide, restore, pin or unpin plus note/expectedRevision. `POST .../settings` accepts locked/note/expectedRevision.
- `POST /community/reports` reports a visible comment or a published profile/organisation link with a reason. Admin report decisions and link blocks are audited. Blocked destinations cannot be republished by replacing a link ID; changing a profile's visibility or editing a link while a report is open cannot make an unrelated new link disappear.
- Organisation links may target the public or authenticated organisation members. Personal links are public only when their profile and individual publishing switches allow it. URLs are never returned to unauthorised viewers or fetched for previews.

Government/public authority is an organisation type with a separate private application and admin review. Proposed subtype, official contacts, services, categories, service communities and identity evidence do not grant access. Approval is bound to the reviewed organisation identity revision. Handling is an UrbanKind coordination workflow, not a municipal API integration or proof of government endorsement. Service communities use the platform's approximate community labels, not certified jurisdiction polygons.

Approved authority managers can assign published eligible issues within approved communities/categories to current staff members. Staff see and update assigned work; managers see their authority's work. Handling remains distinct from NGO volunteer adoption. Progress and completion evidence are public only while the issue is public. Independent participants outside the reporting/authority parties verify completion; the reporter or independent verifier can reopen with feedback. Every write rechecks membership, approval, jurisdiction and parent visibility. Review evidence, staff account identifiers and internal assignee details stay private to authorised staff/admins.

Citizen top-level publishing, reactions, direct messages, live chat, public people directories and real municipal integrations remain explicitly deferred. Their introduction requires a separate product/integration decision rather than silently widening this phase.

## Authority endpoints

- `POST /organisations/:slug/authority`: manager submits expectedRevision (0 initially), subtype, officialWebsite, officialEmail, phone, services, communities, categories and evidenceNote. This resets approval. Scope must retain all communities/categories with handling history.
- `GET /workspace/:slug/authority`: staff receive status/scope and approval state; only managers receive private review contacts/evidence/response and team choices. Choices use public UUIDs and display names.
- `GET /admin/authorities?before=ID`: paginated private application queue. `POST /admin/authorities/:slug/review`: decision approved/rejected, note, expectedRevision and expectedIdentityRevision. Generic NGO verification cannot approve an authority. `POST .../suspend`: note and both revisions revoke handling while preserving history.
- `GET /organisations/:slug/authority`: approved public services/scope only; unapproved applications return no evidence or contacts.
- `GET /workspace/:slug/authority/reports?mode=assigned|eligible&before=ID`: scoped published report cursor pages. Staff see their assignments; managers may discover unassigned eligible reports.
- `POST /organisations/:slug/authority/assign`: issue slug, current member's public UUID as assignee, public note and expectedRevision (0 initially). Assignments are unique per issue and cannot be taken over by a different authority.
- `GET /issues/:slug/authority?before=ID`: public organisation, status, paginated public progress/evidence and viewer verification/reopening permissions. Private staff account identifiers are omitted.
- `POST /issues/:slug/authority`: action progress/completion/verify/reopen, public note and expectedRevision. Completion requires an owned photo key. Independent verification excludes the reporter, completing actor and every member of the handling authority. The reporter or an existing independent verifier can reopen a closed resolution, incrementing its round.

## Moderation and preferences

`GET /admin/community/reports?status=open|resolved|dismissed&before=ID` pages abuse reports. `POST /admin/community/reports/:id/decision` accepts dismiss/hide_comment/block_link, note and expectedRevision. Edited snapshots cannot be hidden without reviewing the current comment. `GET /admin/community/blocked-links?before=ID` and `POST .../:id/unblock` manage destination blocks with reasons/revisions. `PATCH /me/discussion-preferences` accepts enabled boolean; `/me` exposes discussionNotifications.

These are backend routes. Browser requests use the existing same-origin `/backend` proxy. No provider secret or new browser environment variable is introduced.

Review fixes: organisation destination blocks cover both structured links and the public website field. Moderation clears a matching website, preserves unrelated replacements and prevents republication through either channel. Approved public authority scope is read in one SQL snapshot. An existing open authority assignment may be reassigned after separate NGO completion; closed assignments and new assignments on closed reports remain protected.
