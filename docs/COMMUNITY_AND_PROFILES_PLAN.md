# Community communication and profile expansion

Status: profile/publication phase implemented and locally verified; discussions, moderation and government workflows remain planned. Updated 27 November 2026. The delivery order below remains the roadmap.

## Current application

| Area                      | Implemented locally                                                                                                                                 | Remaining                                                                     |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Community                 | Organisation updates, report confirmations, missions, explicitly published external community links                                                 | Comments, replies, messaging, abuse reports and discussion/link moderation    |
| User profile              | Avatar, bio, skills, languages, broad availability, causes, optional approximate community, public/private control and individually published links | Public activity controls and a participant directory, if justified later      |
| Organisation profile      | Separate logo/cover, complete identity/story editor, service areas, founding year, languages, explicit public contacts and structured links         | Government-specific identity and jurisdiction fields                          |
| Organisation verification | Manual admin review; reviewed/pending identity edits reset review and create an audit record                                                        | Government-specific verification and official capabilities                    |
| Organisation editing      | Owners/managers edit name, type, base, neighbourhood, images, contact details and links                                                             | Discussion and link moderation tools                                          |
| Government                | No dedicated type or operational workspace                                                                                                          | Department/jurisdiction model, assignments, routing and official integrations |

Current permissions come from authenticated identity, organisation membership and the server administrator allowlist. Participation preferences never grant management or official permissions.

## Product direction

People keep one personal account and can participate independently or belong to multiple organisations. The planned registration choices are NGO/nonprofit, charitable trust, community collective, and government/public authority; the government choice remains deferred. Government is a proposed extension of the organisation model, with specialised fields and workflows; selecting its type creates an unverified request, never official access.

Keep initial signup short. Additional profile information is optional and can be completed later. Home location is a discovery preference; people and organisations can contribute elsewhere. A government authority's jurisdiction would constrain official handling permissions rather than citizens' reporting locations.

## Community discussions

Start with comments and one level of replies on issues, organisation updates and missions. Keep top-level community publishing restricted to organisation owners/managers initially; citizen posts, reactions, direct messages and live group chat are deferred.

Proposed permissions:

| Actor                      | Allowed behaviour                                                                                                               |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Visitor                    | Read published discussions where the parent content is public                                                                   |
| Signed-in participant      | Comment/reply on an open, visible discussion; edit or remove their own comment; report abuse                                    |
| Organisation owner/manager | Moderate discussions on their organisation's updates and missions; pin an announcement or lock discussion, recording the action |
| Platform admin             | Review reports, hide inappropriate content, lock discussions and retain an audit record                                         |

An organisation must not gain moderation powers over an independent citizen's issue merely by adopting it. Resolve this boundary explicitly when implementing issue discussions. A moderator may hide content but may not rewrite another author's words. Edits display an edited indicator; removed comments retain a neutral placeholder when necessary to preserve replies. Discussion moderation does not change issue resolution status.

Acceptance criteria:

- Server checks parent visibility, ownership, membership and lock state on every operation.
- Comments are paginated, length-limited and rendered as text; replies cannot form unlimited nesting.
- Authors can edit/remove their own comments. Cross-account mutations and inaccessible targets are rejected.
- Abuse reporting, rate limits, moderator reasons and audit entries ship with comments.
- Reply notifications exclude self-notifications and respect recipient visibility/preferences.
- Loading, empty, validation and retry states work on mobile and with keyboard/screen readers.

## External communication links

Add optional structured entries for website, WhatsApp community/group, Discord invite, Telegram, Instagram and LinkedIn. Present these as outbound links under “Connect with this community”; there is no implied API connection, message synchronisation or automatic posting.

Each entry records platform, label, URL, publishing state and intended audience. Organisation owners/managers maintain organisation links. Personal links are opt-in. Validate HTTPS and the expected platform host for platform-specific links; reject executable/custom schemes and misleading hostnames. External links open with appropriate browser isolation. Do not fetch arbitrary submitted URLs server-side to generate previews in the initial version.

Public links require an explicit publish choice. Member-only links must wait for an implemented, server-enforced audience/membership model; do not hide a link visually while returning its URL to unauthorised clients. Joining WhatsApp or another service can expose the participant's identity there, so clearly identify the external destination. Administrators can remove reported malicious links.

## User profile additions

| Detail                                   | Default treatment                                                                  |
| ---------------------------------------- | ---------------------------------------------------------------------------------- |
| Display name, avatar and short bio       | Participant controls publication; support an initial-based avatar fallback         |
| Approximate community                    | Optional public location, separate from precise coordinates                        |
| Causes, skills and languages             | Optional structured selections, reusable in volunteer discovery                    |
| Volunteering availability                | Optional; only publish useful broad availability, not a detailed personal schedule |
| Social/portfolio links                   | Optional, individually published                                                   |
| Login email and personal contact details | Private; never inferred as a public contact channel                                |

Define profile visibility and a public profile API before exposing a directory. The existing `/me` response is an account endpoint, not a public profile contract. Keep home coordinates, authentication identifiers and internal roles out of public responses. Public activity must respect the visibility of its underlying content.

## Organisation profile additions

- Separate logo and cover image, with upload/remove/replace controls.
- Public display name, organisation type, short introduction, detailed story/mission and focus areas.
- Base location and service areas represented separately; service areas do not restrict suitable community contributions elsewhere.
- Optional founding year, languages, public contact email/phone and office/contact information.
- Website and structured social/community links.
- Volunteer opportunities and existing missions, updates and supported work shown together.
- Complete editing workflow with clear ownership and manager permissions.

Public contact details must be entered explicitly rather than copied from the owner's login account. Verification evidence and private reviewer notes need separate access-controlled storage/responses. Existing image publication is not suitable for confidential verification documents. Changing verified identity fields must trigger a clearly defined review/invalidation policy; ordinary bio updates should not silently grant or revoke official status.

## Government/public authority extension

Proposed fields include authority name, authority/department subtype, official contact details, jurisdiction and services handled. Reuse organisation membership for authorised staff, with additional assignment/routing capabilities defined separately from basic membership roles.

Proposed flow: personal signup → register authority → submit verifiable identity/jurisdiction details → administrator review → activate approved official capabilities → receive jurisdiction-relevant reports → assign teams → publish progress and completion evidence → citizen feedback/reopening.

Keep community organisation adoption and government operational responsibility distinct. Jurisdiction and report routing must be enforced by the server. A chosen type, email suffix or community profile preference alone cannot establish official authority. UrbanKind verification must not imply government endorsement or an official complaint submission unless a real agreement/integration supports that claim.

## Delivery order and readiness gates

1. Establish local formatting, type, lifecycle, provider simulation and production-build checks.
2. Expand editable user/organisation profiles and public/private response boundaries; add explicit external link publishing.
3. Add comments/replies together with ownership rules, abuse reporting, moderation and notifications.
4. Add the government type, verification and jurisdiction model, then its assignment/routing workspace.
5. Evaluate broader citizen publishing, reactions and messaging from actual community needs.

Before each phase, define its schema/API contract and migration, ownership/visibility tests, responsive UI states and acceptance criteria. The local pipeline must pass before a change is ready to push. Browser acceptance remains necessary for keyboard behaviour and layout; provider simulation is not evidence of live provider access or output quality.

Open product decisions: final authority subtypes and identity evidence; exact public-profile defaults; whether community groups become separate member-managed entities; moderation appeals; discussion retention/deletion policy. These are not implemented by this document.

## Profile phase delivery — 27 November 2026

Implemented as shared Zod contracts, separate account/organisation profile route modules, explicit public serializers, a reusable external-link editor and feature-specific profile forms. Additive migration `0005_groovy_solo.sql` keeps existing users private by default and existing organisation slugs stable. Signup stays short; richer details are edited later. Both `/media` and legacy `/uploads` enforce the same ownership/publication rules. Local images are no longer exposed by an unrestricted static directory; referenced older civic photos remain compatible.

The phase includes public personal profiles but no people directory or public account/activity API. Organisation contacts are explicitly public; login email and private review evidence are excluded. Member-only links, comments/replies, abuse reporting, administrator link-removal tooling, messaging and government operations are still subsequent phases. Existing presigned downloads can remain accessible until their configured expiry, and previously downloaded images cannot be recalled.

Local validation and browser evidence are recorded in [TESTING.md](TESTING.md). These changes have not been pushed or deployed, and the migration has not been applied to the user's normal local database or production database.
