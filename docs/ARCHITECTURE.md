# UrbanKind architecture

UrbanKind is a multi-city civic impact network. Citizens report and confirm local issues; organisations organise suitable community action; independent neighbours verify the resulting change. It is independent of municipal authorities. Hazardous infrastructure work is routed away from volunteer adoption.

## Workspace

| Location                     | Responsibility                                                                    |
| ---------------------------- | --------------------------------------------------------------------------------- |
| `apps/web/app`               | Next.js routes, server data loading, loading/error boundaries                     |
| `apps/web/components`        | Shared visual primitives, forms, maps, navigation, providers                      |
| `apps/web/features`          | Account, community, organisation, issue and admin experiences                     |
| `apps/web/lib/server-api.ts` | Forwards the session and selected city during server rendering                    |
| `apps/api/src/modules`       | Authentication, access rules, cities/activity, insights, and domain workflows     |
| `apps/api/src/services`      | Media ownership, private R2/S3 storage, OpenAI/SMTP adapters, durable image queue |
| `apps/worker`                | Separately runnable image-processing worker; included in `pnpm dev`               |
| `packages/shared`            | Shared categories, statuses, types and starting-city definitions                  |
| `packages/db`                | Drizzle schema, client and ordered additive migrations                            |
| `postman`                    | Provider contract subset, local mock and reproducible simulation                  |

## Location context

Visitors use a public header and discovery layout instead of the member sidebar and personal dashboards. Before a location is chosen, public report, mission, organisation, feed and support lists default to Everywhere rather than silently defaulting to Pune. The optional discovery prompt offers explicit device detection, search and skipping; selecting an area returns an Everywhere view to local discovery. Exact browsing coordinates remain local to the browser and location-resolution request; server-rendered lists use the selected community slug. This is community-based discovery, not a claimed distance-radius search. Empty views show a reporting action and an Everywhere alternative, while request failures remain retryable errors. Guest `/city` shows real populated sections and no zero-filled aggregate cards. Account, settings, notifications, organisation registration and workspace pages require the actual API session before rendering; login preserves the requested destination. Public report drafting remains available before login. Admin authorization remains independently enforced.

Google Maps and Leaflet share circular report-photo pins, status rings, grouping and a keyboard-accessible preview. Grouping uses zoom-dependent screen-grid cells and preserves all published reports in the supplied view; these groups are not civic hotspots or total platform activity. Images fall back to a neutral marker if unavailable, and no submitted text is parsed as HTML. Google uses native DOM overlays with POI clutter hidden, without requiring a new map ID or a Places lookup for each marker. Map usage still follows provider billing and tile policies. Zooming updates groups, previews link to real report details, and Escape returns focus to the marker. Initial bounds are capped at neighbourhood scale; users can zoom further. Google script/authentication failures use Leaflet, and provider attribution remains visible.

Browsing starts with an optional location, chosen through an accessible custom dialog: permission-based device detection, Google Places search when configured, searchable community suggestions, or any map pin/manual coordinates. The chosen point stays in browser local storage; only its area slug is used in the `uk_city` cookie and `x-city` request header for server-rendered discovery. Profile home location is a separate preference. Users can skip location setup and explore first; permission is never requested automatically.

`POST /locations/resolve` validates world coordinates. A server-only Google Geocoding adapter extracts locality (with postal-town/district fallbacks), region, country and neighbourhood from address components. It reuses or registers the resulting community. Without provider configuration or during an outage, it uses a known community within 35 km as an explicitly approximate label; elsewhere a deterministic half-degree map area is created. Exact report coordinates remain authoritative. Approximate labels are not municipal boundaries. New Indian communities use Asia/Kolkata; other new areas currently use UTC for aggregate charts. Existing administrator-supplied city timezones are preserved.

Reports and missions resolve their own geography on the server from their coordinates, regardless of the browsing cookie or profile home. No city-distance reporting restriction or organisation-base adoption restriction applies. Suitable work, ownership, capacity and independent-verification rules still apply everywhere. Issues, missions, organisations, support and community screens offer local/everywhere discovery; lists remain capped at 60 recent records (organisation directory is uncapped). Details are globally linkable. Legacy demonstrations stay out of normal discovery. The optional versioned live demo dataset appears only when explicitly enabled in platform settings, with Demo labels and read-only civic actions. All demo data remains excluded from nearby suggestions, hotspots and real impact totals. See DEMO_DATA.md for seed, show and hide operations.

`GET /hotspots` derives areas with at least two open non-demo reports using 0.005-degree map cells. These are approximate report-density groups, not official risk levels, deduplicated incident counts or city boundaries. Counts cover stored reports rather than just the latest discovery page.

## Identity and permissions

Email signup and login share an OTP flow. Codes are hashed, expire after ten minutes, have five verification attempts, and cannot be reissued for one minute. Tokens are random; only their hashes are stored. Cookies use HttpOnly, SameSite=Lax and Secure in production. Production never displays codes. Google sign-in uses authorization code + PKCE, state, nonce and local ID-token signature/issuer/audience/expiry validation.

Community onboarding records name, city, neighbourhood, interests and participation preference. Verified allowlisted administrators skip required community onboarding on both email and Google sign-in, defaulting to `/admin`. Explicit safe return paths are preserved. Their community profile remains optional (`/onboarding?mode=community`); skipping the form does not mark it completed or change administrative permissions. Preferences do not grant permissions. Organisation ownership and management live in `organisation_members`. Administrative access comes only from the server's `ADMIN_EMAILS` allowlist. Middleware checks the real API session before `/admin` can stream the app shell: guests/expired sessions redirect to `/login?next=/admin`, signed-in non-admins receive 403, and an unavailable authentication service fails closed with 503. The server page also checks identity before rendering, while every admin API retains its independent authorization check. Requests check ownership on the server. New organisations are unverified; an administrator records identity review decisions with an audit entry.

## Profile publication

Optional personal details are separate from short onboarding: avatar, bio, skills, languages, broad availability and opt-in external links. Existing and new accounts default to private. Public profile URLs use random UUIDs rather than account identifiers. An explicit public serializer excludes login email, neighbourhood, precise coordinates, account permissions and memberships; sharing an approximate city/region requires a separate choice. Public activity/directory discovery is not enabled.

Organisation owners/managers have a complete profile editor, with separate logo/cover, descriptive service areas, founding year, languages and explicitly entered public contacts. Public responses filter out unpublished links; a protected workspace response retains drafts for editing. Shared schemas enforce HTTPS and platform-specific hosts without fetching submitted URLs. Changing a reviewed/pending organisation's name, type or base invalidates that review atomically and records an audit action; ordinary story/contact edits preserve it. Image ownership checks within a transaction use its connection rather than reserving another connection from the single-connection pool.

## Civic workflow

1. A citizen submits a private report with an image and location. Publication checks compare the photo and submitted description. Relevant results without personal-data flags publish automatically; uncertain, irrelevant or identifiable-content results stay private for admin review. Unavailable or exhausted AI also requires admin review.
2. Other citizens confirm observations; two confirmations can mark a reported issue community-verified.
3. An organisation manager adopts a suitable issue wherever the organisation can safely carry out the work.
4. The manager creates a future mission. Joining is atomic and capacity-limited.
5. Organisations publish community updates and resource/skill requests. Verified organisations can publish budgeted demonstration campaigns.
6. An authorised manager submits an owned after-photo and completion note.
7. A citizen outside the reporting and organising parties independently verifies the resolution. This MVP uses one independent verifier; it is a community check, not official certification.
8. The issue, missions, history, activity and city stats reflect the outcome.

Mission signup, contribution uniqueness and resource quantities are checked at the database boundary. Foreign keys protect civic records. Demo records are visibly labelled and excluded from real activity totals and charts.

## Images and background work

Images are limited to 5 MB, decoded with Sharp, bounded to 40 megapixels, auto-oriented, resized to 1800px and re-encoded as JPEG without original metadata. Local uploads remain available. Cloudflare R2 uses the official S3 SDK and presigner against a private bucket; generic S3 remains supported for existing records.

Direct R2 uploads use an authenticated, rate-limited upload ticket with random `incoming/` keys and a signed PUT bound to content type and content length. A user can have at most five active tickets. Completion claims the ticket once, checks object size and ETag, reads a bounded body, verifies the actual image type, decodes/processes it and writes a new immutable final key. The transaction records ownership and completion. Retries return the same completed key. Expired/foreign tickets and forged images are rejected; finalisation failure does not produce usable media. Replaying the temporary PUT cannot alter a processed final object. The worker cleans expired tickets/objects; a one-day R2 lifecycle on `incoming/` also catches late PUT replays or cleanup outages.

Image routes look up ownership or a published civic reference before returning a short-lived signed GET redirect for object storage. Signed redirects are not cached. Published reports and organisation images are deliberately public evidence, even though their bucket is private. New unattached media is owner-only through the media API. Legacy local `/uploads` paths now share the same ownership/publication checks instead of serving the upload directory directly; referenced older civic photos without ownership metadata remain compatible. Private avatars are unavailable to other viewers through either path. Previously issued signed URLs remain usable until expiry.

With OpenAI enabled and configured, report creation atomically enqueues an image job. Workers claim jobs using `FOR UPDATE SKIP LOCKED`, recover stale claims and retry up to three times. The OpenAI Responses adapter sends inline processed image data and the submitted title/description/category/place label as untrusted data, requests strict JSON Schema output with `store:false`, and rejects provider failures, refusals, incomplete responses and invalid data. It checks visible civic relevance and text/photo consistency, without claiming to verify the photo's location. Suggestions do not replace citizen input or certify a resolution. The independent `publication_status` is pending, review, published or rejected. Only a pending submission can be published by the worker; stale attempts and late results cannot override a manual decision. Failed or unavailable checks keep reports private and available to their reporter and admins for manual review. Public discovery, details, aggregates and report-only image references exclude unpublished reports. Public mission links omit unpublished issue details. Admin approval/rejection is audited. Existing records remain published on upgrade except rejected records and known irrelevant/personal-data flags, which are withheld. Comprehensive content moderation and automatic face/plate redaction are not implemented; model accuracy still requires live acceptance testing.

## Integration administration

`platform_settings` stores validated non-secret behaviour and an integer revision. `GET/PUT /admin/integrations` enforce the server administrator allowlist; updates require the expected revision and create an audit record. AI enablement, approved model selection, image detail/output budget, SMTP/Resend/disabled transport, direct-upload enablement and bounded signed-URL lifetimes are configurable. Environment variables hold secrets, provider endpoints, sender identity, approved model list and storage deployment selection. API and worker read current database settings on the next request/job, without relying on a process-local settings cache. Disabling AI pauses claiming jobs; it does not cancel an already running provider request. Successful analysis records provider/model/settings revision alongside suggestions.

Nodemailer is a transport library, not a delivery service: it connects to the configured SMTP provider. Production/non-loopback SMTP requires TLS; timeouts bound connection and delivery. Rejected/failed email removes the matching unused code and never silently falls back to development delivery. Explicit local auth codes are returned only when no configured email transport is available and local development auth is enabled. Resend remains an optional adapter.

## Design

The public site explains the purpose through typography, photographs and a clear participation journey. The citizen app emphasises local discovery and short tasks. The organisation workspace supports operational forms. Admin screens focus on evidence and decisions. All share forest green, lime accents, accessible focus states, consistent spacing and responsive navigation. Mobile uses bottom navigation through the entire tablet breakpoint; desktop uses a persistent rail.

## Operational limits

Personal profile edits use a revision counter and row lock, independently of optional basic onboarding fields. Stale edits fail with 409 rather than re-publishing an older visibility setting. The editor retains its own snapshot and offers explicit reload recovery. Mission signup lives in a typed transaction service; completion and signup coordinate on the same mission row, with eligibility checked after locking. Mission queries aggregate the one-to-many campaign relationship, retaining all campaigns without multiplying mission rows or volunteer totals. Media cleanup claims include a five-minute retry lease to prevent persistent deletion failures from occupying every batch. Report photo decoding is tracked separately from submission; pending or failed replacement selections block sharing, while preserving the previous image until success or explicit discard.

Account normalisation remains separate planned work: `profiles.user_id` is still the existing email-based internal identifier. Introducing UUID accounts, login identities and a dedicated users table requires a separate migration of all ownership/session references; it is intentionally excluded from this bug-fix release.

Campaigns are simulations, not payment processing. Organisation review is manual. Geography falls back to approximate map areas when Google is unavailable; no administrative-boundary accuracy is claimed. Rate limiting is per API process; a multi-instance deployment should add a shared gateway or datastore limiter. Maps fall back to OpenStreetMap when Google is not configured or fails to load. No government integrations or automatic physical-world verification are claimed.

## Release delivery

GitHub Actions CI compiles the API/worker/shared libraries, builds Next.js standalone output, runs source tests and boot-tests a sealed runtime artifact against an ephemeral PostgreSQL service. A separate manual-only deployment consumes an exact successful trusted-main CI artifact. The VM receives compiled JavaScript, standalone output, production dependencies, SQL migrations and small PM2/validation helpers; it performs no dependency installation, compilation or tests. Private production settings remain in the server shared environment. See [DEPLOYMENT.md](DEPLOYMENT.md) for provenance, native-platform checks, bounded activation and application-only rollback.

## Review hardening — 27 November 2026

Separate optimistic revisions protect organisation profile edits and identity review requests. A stale editor receives 409 instead of overwriting a newer snapshot; identity approval compares the review revision shown to the administrator. Issue resolution rounds preserve repeat-verification history after reopening. Database migrations add these counters with defaults so existing accounts and history remain usable.

Shared form upload tracking blocks submission while any upload is pending and preserves the previous image until a replacement succeeds. API field errors reach the form's accessible error summary; numeric fields enforce range/step limits. Expired report sessions save text and the committed IndexedDB photo before redirecting to login. Account refresh errors retain known identity, show a retry notice and ignore stale responses. Organisation switching aborts old requests and resets the workspace section.

Unused tracked media is collected in bounded batches after a seven-day grace period. All reference writes validate/lock media inside the same transaction as attachment. Cleanup takes exclusive row locks, marks an unreferenced object as deleting, commits, then performs storage I/O outside the database transaction. Failed deletions retry from the persisted claim; retained report/completion evidence is excluded. This avoids holding the API's database connection during slow object-store deletion and prevents attachment/cleanup races.

Community discussions use parent visibility checks, revisioned author/moderator actions, cursor pages and database-backed account rate limits. Destination blocking and moderation are separate from issue resolution. Public authority handling uses separate application/assignment/update tables; authority rights bind to reviewed identity revisions and approved communities/categories. Staff identifiers and review evidence are excluded from public responses. See [COMMUNITY_API.md](COMMUNITY_API.md).

Public layout identity is best-effort and request-cached: missing, expired or unavailable account checks render visitor presentation rather than failing public discovery. Both the application layout and public home use this resolver, with a bounded account request. The client provider retains its account retry notice. Protected-route middleware and every private API keep their independent authentication/authorization checks and continue to fail closed.
