# Community and profile roadmap

Updated 27 November 2026. Implementation and local verification are complete. Production rollout uses the tested CI artifact and applies the additive migrations before activation.

## Delivery status

| Phase                         | Result                                                                                                                                                                                                    |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Quality gates                 | Formatting, TypeScript, isolated database lifecycle tests, credential-free provider simulation and production build                                                                                       |
| Profiles                      | Editable personal and organisation profiles, separate logo/cover, causes, skills, languages, availability, service areas, explicit contacts and publication controls                                      |
| Discussions                   | Comments and one reply level on published issues, organisation updates and missions; author edits/removal/restoration, pagination and edited indicators                                                   |
| Community moderation          | Private abuse reports, admin queue, reasons/audits, hide/restore, three pinned announcements per thread, locks and database rate limits                                                                   |
| Notifications                 | In-app comment/reply notifications, self-notification exclusion and an independent discussion preference                                                                                                  |
| Community links               | HTTPS/platform validation, explicit publishing, organisation members-only audiences, reports, destination blocks and explicit owner republishing after unblock                                            |
| Government/public authorities | Dedicated registration type, private application, manual approval/suspension, approved service communities/categories, staff assignment, public progress/evidence, independent verification and reopening |
| Broader social features       | Evaluated and deferred: citizen top-level posts, reactions, DMs, live chat, a public people directory and separate community-group membership                                                             |

The last row is a product boundary, not an implemented messaging system. External WhatsApp, Discord, Telegram, Instagram and LinkedIn links open those services; UrbanKind does not sync or automatically publish messages there. Real municipal integrations require an actual provider agreement and API contract and are not represented as available.

## People and organisations

One personal account can participate anywhere and belong to multiple organisations. Signup stays short; richer profile information is optional and editable later. Home location is a discovery preference, not a reporting restriction.

Personal profiles start private. People separately choose public visibility, approximate community sharing and link publication. Public serializers exclude login email, authentication identifiers, private coordinates and internal roles. Comments deliberately display the author's chosen name even when their optional personal profile is private; the composer explains this before posting.

Organisation types are NGO, trust, collective and government/public authority. Owners/managers edit identity, story, separate logo/cover, base, service areas, languages, founding year, deliberately entered contacts and links. Identity edits invalidate a reviewed identity; ordinary bio edits do not silently alter verification. A government type or email suffix grants no authority permissions.

## Discussion permissions

| Actor                      | Permissions                                                                                                                             |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Visitor                    | Read discussions attached to visible public content                                                                                     |
| Signed-in participant      | Comment/reply in an open thread, edit/remove own visible content, restore own removed content in an open thread, report abuse           |
| Organisation owner/manager | Moderate only their organisation's updates and missions; hide/restore, pin/unpin root announcements and lock/unlock, with reasons       |
| Platform administrator     | Moderate visible discussions, review abuse reports, block/unblock malicious destinations, review/suspend authorities and inspect audits |

Adopting a citizen issue never grants its organisation discussion moderation rights. Moderators cannot rewrite another author's words. Discussion moderation does not change issue resolution status.

Parents are checked on every request; issue discussions are unavailable when the issue is withheld. Replies cannot cross threads or become deeply nested. Comments are plain text with a 2–2,000 character limit. Cursor pagination loads 20 root comments and initial replies, with separate reply pagination. Up to three announcements remain pinned. Database-backed limits allow six new comments and five abuse reports per account per minute, in addition to the application request limiter. Concurrent edits and review decisions require the current revision.

Removal is reversible soft removal: public placeholders retain reply context; stored text remains available to its author and authorised moderators. Moderators can restore hidden content; authors cannot bypass a moderation hide. Locks block posting, edits and restores while allowing authors to remove their own visible content. Retention is described in the Privacy page. Permanent deletion and formal moderation appeals remain separate policy work, not a promised self-service feature.

In-app notifications go to the parent content author or the author being replied to, exclude self-notifications and respect the recipient's discussion preference. Notification text omits comment snapshots. Following the link rechecks current parent visibility. Discussion notifications do not send email.

## Links and audience controls

Links are structured, opt-in and validated for HTTPS and expected service hosts. No arbitrary URL preview fetching occurs. Personal links require both public profile visibility and individual publication. Organisation links can be public or members-only. Membership filtering occurs on the server, including public directory/home serializers; hiding a URL only in the UI is insufficient.

Signed-in viewers can report a link they can access. Administrators review the submitted destination snapshot, record a reason and may block it. Blocking unpublishes matching destinations, increments the profile revision and prevents republication by replacing the link ID. A changed unrelated URL is not removed by an older report. Unblocking does not automatically republish a link: the owner must deliberately publish it again. External destinations remain outside UrbanKind's control.

## Authority workflow

1. Sign in and register an organisation as government/public authority.
2. Open **Workspace → Authority**. Submit subtype, official review contacts, official website/registry reference, services, service communities/categories and private identity/jurisdiction evidence text.
3. A platform administrator independently checks the evidence in **Admin → Authorities** and approves or rejects with a private review response. Confidential documents must not be uploaded through the public photo service.
4. Approval binds to the organisation identity revision. Resubmission or an identity change pauses handling until a new review. Administrators can suspend approved handling with an audited reason.
5. Approved managers see eligible published reports in their approved communities/categories and assign a current team member. Staff see and update their own assigned reports; managers manage their authority's assignments. One authority handles a report at a time.
6. Staff publish progress and an owned completion photo. Public updates expose no staff account identifier or private application evidence. Media access is withdrawn when the issue is withheld, subject to already issued signed URLs/copies.
7. An independent participant outside the reporter and authority team verifies completion. The reporter or an independent verifier may reopen a closed resolution with a public reason. Each resolution round is retained.

Service communities are approximate UrbanKind community labels, not certified jurisdiction polygons. Scope cannot drop communities/categories with handling history; cross-authority transfers and legal boundary changes need a separate migration/administrative design. Assignment uses existing membership and a public UUID reference rather than exposing login email in assignment controls.

Authority handling remains separate from NGO adoption and volunteer work. When no community organisation has adopted the issue, authority progress/verified completion updates the issue lifecycle. If an NGO is also involved, their completion histories remain independent. UrbanKind coordination is not an official municipal complaint receipt, government endorsement or certification.

## Structure and rollout

- Shared contracts: `packages/shared/src/community.ts`, `authority.ts`, `profiles.ts`.
- Database: additive `0011_community_discussions.sql` and `0012_authority_workflows.sql`; existing account identifiers remain unchanged.
- API: separate discussion, moderation, application and handling modules with domain services and explicit public/private responses.
- UI: discussion/reporting/preferences, admin review tools and an authority workspace; existing custom selects and uploads are reused.
- HTTP contracts: [COMMUNITY_API.md](COMMUNITY_API.md). Validation and browser evidence: [TESTING.md](TESTING.md).

No new provider keys are required. The normal deployment applies the two migrations before activating API/web/worker artifacts. Existing profiles, civic reports and organisation URLs are preserved. The deferred UUID account-table migration is not part of this phase.
