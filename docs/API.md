# API reference

## Notification state

- `GET /notifications` requires a session and returns `{notifications, unreadCount, latestId}`. The newest 50 items are returned; unread totals cover all. This private, non-cacheable read never marks items read.
- `POST /notifications/:id/read` marks the owner's item and returns `{saved, unreadCount}`. Foreign IDs return 404.
- `POST /notifications/read` accepts `{throughId}` and returns `{saved, throughId, unreadCount}`. Legacy empty requests use the current maximum.
- `PATCH /me/notification-preferences` accepts `{email: boolean}`. Owner-only `/me` includes `user.notificationEmails`. Discussion preferences remain independent.

See [delivery behavior and verification](NOTIFICATIONS.md).

Seed provenance is informational. All records use normal discovery, counts, discussions and workflows, with the same publication, ownership, moderation, capacity and verification rules. Existing remarks and stored records are preserved. Historical seed markers no longer determine runtime access.

For report actions, paginated discovery/history, team access changes, mission management, pledges, privacy requests and readiness, see [Operational workflows](OPERATIONAL_WORKFLOWS.md). That document describes the current additions to the historical contracts below.

The API listens on port 4000 locally. Browser calls go through the Next.js `/backend` rewrite; public processed images use `/media/:key`. All JSON successes are `{ "ok": true, "data": ... }`; failures are `{ "ok": false, "error": { "code", "message", "details"? } }`. Image responses are binary. Input schemas live beside their domain routes in `apps/api/src/modules` and `routes.ts`.

## Context and access

`GET /organisations/:slug` returns bounded `issues` and `missions` arrays, an effective `limit` (default 12, maximum 50), and independent `pagination.issues` / `pagination.missions` metadata containing `total` and `nextCursor`. Continue through `GET /organisations/:slug/issues?limit=12&before=...` or `/missions`. Pass the returned opaque cursor unchanged. Issues keep open-first creation-time ordering and exclude unpublished records; missions retain ascending start-time and ID ordering. Neither list is restricted to the viewer's current browsing city. Unknown organisations return 404.

Google sign-in queues optional account-photo preparation without waiting for image downloads or storage. Only the signed-in owner's `/me` response includes `user.photoPending`; it exposes no provider URL or queue details. Photo privacy and manual-choice rules remain unchanged.

`GET /issues/map` returns `{issues, total, limit, truncated, bounds}` independently of list pagination and Home previews. It shares public publication, `city`/`scope=everywhere`, `category`, `state=all|open|resolved` and literal `q` filters. Pins use the shared `ReportMapPoint` contract: only slug, title, category/label, severity, status/label, neighbourhood, coordinates, photo, city and publication status. Descriptions, AI analysis, completion evidence, confirmations and organisation details remain in full report reads; the map query does not join those tables.

Without a viewport, the bootstrap returns the matching geographic extent and at most 200 lightweight pins. The map fits that extent once. Subsequent debounced pan/zoom requests provide all four `south`, `west`, `north`, `east` bounds and load only that area; latitude must be between -90 and 90, longitude between -180 and 180, and south must not exceed north. A west longitude greater than east represents an antimeridian crossing. Partial, invalid or non-finite bounds return 400. Only valid world coordinates are counted. Above the fixed 200-pin cap, the latest reports are sampled round-robin across statuses so an open backlog cannot hide older resolutions. `total` counts matching geocoded reports within the requested area, `bounds` is their extent (null when empty), and `truncated` explicitly identifies partial coverage. Zoom or narrow filters for more detail. Updating pins never re-centres the map.

`GET /issues` remains open-first and uses cursor pagination (`before`); its `limit` defaults to 12 and accepts 1–50. The response includes the effective `limit`. Organisation, mission, update, campaign, resource and activity discovery share that default and maximum. Home previews are bounded to four issues, four upcoming missions and three organisations; their metrics still count all matching records.

`GET /admin/organisation-reviews` requires an administrator session. It returns only pending,
non-government applications, ordered by organisation ID ascending. Optional `after`
is a positive ID cursor; `limit` defaults to 20 and accepts 1–50. The response data is
`{organisations, total, nextCursor}`; `total` counts all matching pending requests and
`nextCursor` is the last returned ID when another page exists, otherwise null. Each row includes
its identity evidence and `review_revision` for the existing decision endpoint. Cursor paging
remains stable when a previously loaded request is reviewed. Guests receive 401, non-admins
receive 403, and invalid cursors/page sizes receive 400. Responses are private and not cached.
The legacy `/admin.organisations` snapshot remains bounded and now filters pending applications
before its limit; the administration UI uses the paginated endpoint.

`GET /home` returns at most three organisations, ordered by verification, name and ID.
It includes four issue previews and four upcoming mission previews. Preview limits do not
change complete activity totals. Directories remain the full discovery destinations.

Reports include `publicationStatus`: `pending`, `review`, `published` or `rejected`. `POST /issues` saves a private submission and returns 201, which does not mean publication succeeded. The worker publishes suitable evidence, or leaves it for manual review; missing/failed AI never publishes automatically. Guests and other users receive 404 for unpublished report details and report-only photos. Reporters find their private submissions in `/activity`; admins see the review queue at `/admin`. `POST /admin/issues/:slug/moderate` accepts `status: published|rejected|reopened` and a reason of at least 10 characters. Approval is a publication decision, not official verification. The frontend animates pending checks and shows published, not-published or awaiting-review results.

For city-scoped reads, `?city=mumbai` takes precedence over `x-city`, followed by the `uk_city` cookie and the API fallback of Pune. Public screens use Everywhere until a browsing location is chosen. Unknown area slugs return 400; resolve a point first to register an area. Details addressed by slug remain globally accessible. Writes that require an account use the `uk_session` HttpOnly cookie. The browser sends credentials and the server renderer forwards them. Mutations reject a mismatched Origin header. Limits are 10 OTP requests/verifications per IP/minute and 60 other mutations per IP/minute, plus a per-email resend cooldown and per-code attempt counter.

| Status    | Meaning                                                                   |
| --------- | ------------------------------------------------------------------------- |
| 400       | Invalid input, unknown area or invalid world coordinates                  |
| 401       | Missing/expired session or invalid/expired/consumed code                  |
| 403       | Ownership, organisation, independent-review, admin or origin check failed |
| 404       | Resource absent                                                           |
| 409       | Duplicate action, capacity limit or invalid lifecycle transition          |
| 413 / 415 | Oversized or invalid image                                                |
| 429       | Request/code cooldown limit                                               |
| 502 / 503 | Upstream failure or integration not configured                            |

`POST /locations/resolve` accepts `{lat,lng}` without requiring an account and returns `{city,lat,lng,address,neighbourhood,source}`. `source` is `google`, `nearby` or `coordinates`; only `google` supplies a provider-derived administrative label. No permission prompt is triggered by the server. Device-location permission is requested by the browser after the user chooses it. This route shares the normal mutation Origin and IP rate limits.

`?scope=everywhere` broadens home, issues, missions, organisations, feed, resource requests and hotspots beyond the browsing area. Global home returns `city: "Everywhere"` and `citySlug: null`; activity totals include all eligible records. Seed provenance does not restrict discovery or counts. `GET /hotspots` returns approximate 0.005-degree groups with at least two open published reports, including centre coordinates and report counts. It does not classify civic risk.

`GET /issues` supports `category`, `state=all|open|resolved` and `q` (up to 200 characters). Text search matches literal text in the title, description, neighbourhood or address. Filters and publication visibility apply before the configured page limit (12 by default, up to 50). The response is `{issues,total,nextCursor,limit}`. Active reports appear before closed reports; each group uses creation time and ID, newest first. Pass the opaque `before=<nextCursor>` with unchanged filters and location. It preserves the boundary's status group, full timestamp precision and ID; older slug-based bookmarks remain accepted. Records changing groups between requests may be seen again, and the client deduplicates by slug. Open and Resolved filters keep their usual meaning. Maps independently fetch bounded viewport data through `/issues/map`; list pagination cannot hide resolved map pins.

Validation errors retain `details.fieldErrors` and `details.formErrors` and also include a bounded `details.issues` array of `{path,message}` for precise nested-field feedback. Clients must never treat this metadata as authorization.

Report creation and mission creation derive their area from the submitted coordinates. They never change the profile home community. Organisation adoption checks ownership, lifecycle and suitability, with no same-city restriction.

## Accounts

| Method and path                 | Input / behavior                                                                                   |
| ------------------------------- | -------------------------------------------------------------------------------------------------- |
| `GET /auth/options`             | Availability of email, Google and local development auth                                           |
| `POST /auth/request`            | `{email}`; requests an OTP. `devCode` exists only with explicit local auth enabled                 |
| `POST /auth/verify`             | `{email,code}`; consumes code, creates profile if needed, sets cookie; returns onboarding state    |
| `GET /auth/google?next=/report` | Starts Google OAuth; callback validates state, PKCE exchange and ID token                          |
| `GET /auth/google/callback`     | Provider callback, redirects to safe return path or onboarding                                     |
| `POST /auth/sign-out`           | Invalidates current session and clears cookie                                                      |
| `GET /me`                       | Private profile, owned/team organisations and admin access, or `{user:null}`                       |
| `PATCH /me`                     | `{name,city,neighbourhood,interests,role}`; role is a participation preference, not access control |

## Profile publication and organisation editing

`PATCH /me/profile` updates the signed-in person's optional profile details: `{bio,avatar,skills,languages,availability,visibility,showCommunity,links,expectedRevision}`. All fields are required for this detail form; basic onboarding remains a separate `PATCH /me` contract. Read `expectedRevision` from `GET /me`'s `user.profile.revision`. The server locks the profile and rejects stale revisions with 409; a missing revision is a validation error. Success returns `{saved:true,profile}` with the incremented revision. The form keeps a local revision snapshot until a successful save or explicit reload, preventing background account refreshes from silently rebasing old edits. `avatar` is an owned processed media key or an empty string. Visibility defaults to `private`; availability is `not_specified`, `weekends`, `weekdays`, `evenings` or `flexible`. No client-submitted role or administrator flag can grant permissions. `GET /me` includes the private `user.profile` detail object and its random `publicId`.

`GET /people/:publicId` returns `{profile}` only for explicitly public profiles; private/missing profiles return 404. Its exact allowlist is public ID, display name, avatar URL, bio, interests, skills, languages, broad availability, optional approximate community `{name,region,country}`, and published links. Login email/user ID, neighbourhood, precise coordinates, internal roles and organisation memberships are excluded. Public pages do not expose an activity directory. Account/public-profile responses and media responses use private/no-store caching; already issued object-storage signed URLs remain valid until their short expiry. Both `/media` and the legacy `/uploads` path enforce the same publication/ownership check. Older local images without a media record are served only when an existing public civic record references them.

`GET /workspace/:slug/profile` returns `{profile,revision}` and requires an organisation owner/manager and returns the editable profile, including draft links and media keys. Ordinary members and other accounts receive 403; visitors receive 401. `PATCH /organisations/:slug` requires `expectedRevision` from that snapshot plus a nonempty subset of `{name,kind,city,neighbourhood,summary,about,focus,website,cover,logo,serviceAreas,languages,foundingYear,contactEmail,contactPhone,publicAddress,links}`. Image replacements require owned media; unchanged images can be retained by another authorised manager. Service areas are descriptive labels rather than permission boundaries. Public contact details must be entered explicitly and are never copied from an account email. Verification evidence and reviewer notes are absent from this profile contract.

Changing the name, type, city or neighbourhood of a verified/pending organisation atomically clears its verification, resets status to `unverified`, clears the old evidence fields, and records `organisation.identity_changed`. Profile edits increment the revision. Stale edits return 409 without applying any fields, and the browser keeps the unsaved form. The response includes `reviewRequired:true` when identity review was invalidated; the organisation submits a new review request separately. Other profile edits preserve identity review. All profile edits record an audit action without copying contact or link values into the audit detail. The organisation slug remains stable. Government organisations use separate identity and coordination-scope review, documented in [Community API](COMMUNITY_API.md); no official municipal integration is implied.

Links have `{id,platform,label,url,published}`: a UUID, supported platform (`website`, `whatsapp`, `discord`, `telegram`, `instagram`, `linkedin`), label up to 60 characters, HTTPS URL up to 500 characters, and explicit publication flag (default false). Up to eight links are allowed, with unique IDs. Platform-specific hosts are allowlisted; credentials, custom ports and non-HTTPS URLs are rejected. Public APIs remove draft links on the server, including from organisation lists and detail pages. A public personal link also requires its parent profile to be public. Organisation links can be public or member-only through the audience controls documented in [Community API](COMMUNITY_API.md). Abuse reports and administrator destination blocking are implemented. External group membership, URL previews, external posting and messaging integrations are not performed.

## Discovery and activity

| Method and path                                   | Behavior                                                                                   |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `GET /health`                                     | API process health; does not claim database/provider health                                |
| `GET /cities`                                     | Supported city records and centres                                                         |
| `GET /home`                                       | Scoped activity totals and bounded issue, mission and organisation previews                |
| `GET /issues`                                     | Scoped reports; category/status/search filters; cursor pagination, default 12, maximum 50  |
| `GET /issues/nearby?lat=...&lng=...`              | Up to five nearby reports within 450 metres; optional category                             |
| `GET /issues/:slug`                               | Report, timeline, related missions, nearby reports and viewer state                        |
| `GET /organisations` / `GET /organisations/:slug` | Discovery/profile and organisation's issues/missions                                       |
| `GET /missions` / `GET /missions/:slug`           | City missions/details and viewer participation                                             |
| `GET /campaigns/:slug`                            | Budget, simulated contributions and current viewer contribution                            |
| `GET /feed`                                       | Recent public organisation updates for the city                                            |
| `GET /resource-requests`                          | Public material/skill requests and pledged quantities                                      |
| `GET /insights`                                   | Database aggregates by category/status/neighbourhood/month; includes all published records |
| `GET /activity`                                   | Signed-in user's reports, missions, contributions and organisations                        |
| `GET /notifications` / `POST /notifications/read` | Private notifications and mark-read action                                                 |
| `GET /integrations`                               | Availability flags and the intentionally public, referrer-restricted Maps browser key      |

## Reporting and participation

| Method and path                      | Input / access                                                                                                                  |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| `POST /issues`                       | Account required. Multipart `photo,title,summary,category,severity,neighbourhood,address,lat,lng`; selected city supplies scope |
| `POST /issues/suggest`               | `{text}`; deterministic description helper, explicitly not image AI                                                             |
| `POST /issues/confirm`               | `{slug}`; one confirmation per account/report; reporter cannot self-confirm                                                     |
| `POST /issues/:slug/adopt`           | `{organisation}`; manager of a same-city organisation; rejects unsafe volunteer infrastructure categories                       |
| `POST /issues/:slug/completion`      | `{organisation,photo,note}`; manager, correct adopted issue, owned processed media key                                          |
| `POST /issues/:slug/verify`          | `{note}`; pending resolution, independent citizen outside reporter and organisation membership                                  |
| `POST /issues/:slug/analysis`        | Reporter only; queues configured AI after a failed/unrequested analysis                                                         |
| `POST /missions/join`                | `{slug}`; account required, future/open mission, available capacity                                                             |
| `POST /campaigns/contribute`         | `{slug,amount}`; whole rupees 100–50,000; one simulated contribution/account/campaign                                           |
| `POST /resource-requests/:id/pledge` | `{quantity,note}`; account required, remaining quantity and duplicate protection                                                |

## Organisation management

| Method and path                          | Input / access                                                                                                                           |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /organisations`                    | Account required; `{name,kind,summary,about,focus,city,neighbourhood,website?,cover?}`; creator becomes owner, profile starts unverified |
| `PATCH /organisations/:slug`             | Manager; `{summary,about,focus,website}`                                                                                                 |
| `POST /organisations/:slug/verification` | Manager; `{registrationNumber,note}` with independent registry references                                                                |
| `POST /organisations/:slug/members`      | Owner only; `{email,role:admin/member}`; existing account required                                                                       |
| `GET /workspace/:slug/team`              | Manager-only team and volunteer list; no public private contacts                                                                         |
| `POST /missions`                         | Manager; organisation, optional adopted issue, title, summary, future ISO startsAt, goal, location, safety, bring, optional owned photo  |
| `POST /campaigns`                        | Verified organisation manager; mission, title, summary, `items:[{label,estimate}]`; target derives from budget, always simulated         |
| `POST /posts`                            | Manager; `{organisation,body,photo?}`; public organisation update                                                                        |
| `POST /resource-requests`                | Manager; `{organisation,kind:resources/skills,title,description,quantity,unit}`                                                          |

## Media and administration

`POST /media` accepts one JPEG/PNG/WebP and returns `{key,url}` after decoding and normalization. It requires an account; subsequent workflow writes verify that the account owns the media key. `GET /media/*` serves public civic images. Do not upload confidential documents there.

`GET /admin` requires an allowlisted administrator. It returns pending organisation review data, recent reports, image jobs and audit history. `POST /admin/organisations/:slug/review` records `{decision:verified/rejected,note}` for a pending identity review. `POST /admin/issues/:slug/moderate` records `{status:rejected/reopened,note}` and a public timeline entry. `POST /admin/cities` adds `{slug,name,region,country,lat,lng,timezone}`. Administrator access is checked on every action.

## Configurable integrations

`GET /admin/integrations` returns `{settings,revision,models,credentials,available}` for administrators only. Credential fields are presence/readiness flags, storage deployment selection and configured sender identity; keys/passwords/endpoints are not returned. `PUT /admin/integrations` accepts `{settings,revision}` using the shared strict schema. It rejects unknown fields, models outside `OPENAI_ALLOWED_MODELS`, out-of-range budgets/expiry and stale revisions (409). Successful updates increment revision and write a non-secret audit record.

`settings.ai` contains `{enabled,model,detail:auto/low/high,maxOutputTokens:400..3000}`; `settings.email` contains `{provider:smtp/resend/disabled}`; `settings.storage` contains `{directUploads,uploadUrlSeconds:60..300,downloadUrlSeconds:60..900}`. API and worker load database settings on their next relevant operation. Admin settings do not contain credentials or arbitrary service URLs.

## Direct R2 media protocol

- `GET /media/options`: `{direct,maxBytes}`. A false direct flag uses the existing authenticated multipart `/media` path; it does not silently switch the selected storage bucket.
- `POST /media/uploads`: authenticated `{mime:image/jpeg|image/png|image/webp,size:1..5000000}`. Returns `{id,url,method:PUT,headers,expiresIn}`. The random staging key and signed type/length are generated by the server. At most five active tickets per account.
- Browser PUT: send the exact Blob to the returned URL with the returned Content-Type; browsers set Content-Length automatically. No application cookies or server keys are sent to R2.
- `POST /media/uploads/:id/complete`: claims an owned, pending, non-expired ticket; validates size/type/ETag, decodes/processes bytes, persists owned final metadata and returns `{key,url}`. Invalid images are rejected; in-progress/expired claims return 409, foreign or missing tickets 404. Repeated completion of a finished ticket returns its existing key while the ticket remains retained.
- `POST /issues` also accepts JSON with the ordinary report fields and `photo:<completed owned key>`. The multipart report path remains compatible. Raw staging keys are never accepted as report evidence.
- `GET /media/*`: unpublished media requires ownership; published civic references remain public. R2/S3 images return a non-cached 302 to a bounded signed GET URL. Local processed images remain read-through. Legacy local `/uploads` URLs share these authorization checks; unreferenced files are not served directly.

OpenAI image jobs use the Responses API with inline processed images and a strict JSON Schema. Results record provider/model/settings revision. SMTP sign-in delivery uses Nodemailer with TLS on external/production connections. Failed delivery removes that request's login code; it never returns a development code as an error fallback.

Authentication routing: `POST /auth/verify` accepts optional `next` and returns `{user:{name,onboarded,admin},redirectTo}` after verifying the code. The administrator flag comes only from the server allowlist; client-supplied admin flags are ignored. Google callback uses the same shared destination rule. Admins skip required community onboarding without pretending it is complete; citizens retain their onboarding/return-path flow.

## Review fixes — optimistic concurrency, request budgets and retention

The admin review queue includes `review_revision`. `POST /admin/organisations/:slug/review` requires `{decision,note,expectedRevision}`. Submitting or replacing a verification request, changing its identity, or deciding it increments the counter. An administrator cannot approve an old request after the owner changes/resubmits it: the server returns 409 and requires a fresh queue snapshot. Profile revision and review revision are separate so a draft edit cannot silently overwrite an unrelated newer field.

An issue reopening starts a new resolution round. Verification history uses `(issue_id,user_id,round)` so the same independent citizen can verify a later cleanup while earlier notes remain intact. Independence and lifecycle checks still apply. Report and completion images are retained as civic evidence even if a later completion changes the current after-photo.

Before per-field validation, JSON inputs are bounded to 100 entries per collection/object, 12 nested levels and 2,000 visited values; excess returns a small 413 response. Route-specific limits remain stricter (for example, 20 campaign items and eight links). Campaign/resource creation authenticates before schema parsing. The existing multipart image limit remains 5 MB. Production dependency auditing is now a CI gate.

The worker removes at most three tracked orphan images per cleanup pass after they are seven days old. Private avatars and every current civic/organisation reference are protected; retained civic evidence is never collected. Row locks coordinate reference attachment with a durable deletion claim, and claimed keys cannot be newly attached. Each claim sets `cleanup_after` five minutes ahead; failed deletions wait until that time so subsequent passes can collect other eligible images. Previously issued signed downloads can remain usable until their configured expiry.

Mission responses contain one row per mission. `campaigns` lists all linked campaigns newest first, with ID as a deterministic timestamp tie-breaker. `campaign` remains the newest campaign for existing clients. Support discovery uses the full list, so older campaigns remain discoverable. Signup locks the mission before checking its status, start time and capacity; a request waiting behind completion receives 409, with no registration inserted. An already registered user retrying an open/full mission receives `{added:false}` without consuming another place.

## Profile settings scopes

Signed-in users can update their own profile using independent scopes:

- `PATCH /me/profile/photo`: `{ avatar, expectedAvatar }` attaches owned media or removes the photo. It preserves all profile content and privacy fields, rejects a conflicting photo choice, and supports retrying the same successful attachment without re-uploading. Manual removal continues to suppress Google photo re-import.
- `PATCH /me/profile/details`: `{ details, expected }` atomically updates the shared `profileContentSchema` fields: name, community, neighbourhood, participation role, causes, bio, skills, languages, availability and external links. `expected` contains the previously loaded content snapshot. Photo/privacy changes do not invalidate a details draft; competing content edits return 409.
- `PATCH /me/profile/privacy`: `{ privacy, expected }`, both using `profilePrivacySchema`, changes only `visibility` and `showCommunity`. It cannot alter photos or personal content. Competing privacy edits return 409.
- `GET /me/profile/preview`: authenticated owner-only public-profile projection, including for a private account, without publishing it. Public `/people/:publicId` access remains restricted to public profiles.

The existing `/me` and `/me/profile` contracts remain compatible. New settings mutations validate strict input scopes and hold the account row lock while comparing and saving. Each operation rejects attempts to include another scope's fields.
