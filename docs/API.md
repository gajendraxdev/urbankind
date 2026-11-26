# API reference

The API listens on port 4000 locally. Browser calls go through the Next.js `/backend` rewrite; public processed images use `/media/:key`. All JSON successes are `{ "ok": true, "data": ... }`; failures are `{ "ok": false, "error": { "code", "message", "details"? } }`. Image responses are binary. Input schemas live beside their domain routes in `apps/api/src/modules` and `routes.ts`.

## Context and access

Pass `x-city: mumbai` or `?city=mumbai` for city-scoped reads. The default is the `uk_city` cookie, then Pune. Unknown area slugs return 400; resolve a point first to register an area. Details addressed by slug remain globally accessible. Writes that require an account use the `uk_session` HttpOnly cookie. The browser sends credentials and the server renderer forwards them. Mutations reject a mismatched Origin header. Limits are 10 OTP requests/verifications per IP/minute and 60 other mutations per IP/minute, plus a per-email resend cooldown and per-code attempt counter.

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

`?scope=everywhere` broadens issues, missions, organisations, feed, resource requests and hotspots beyond the browsing area. Public discovery excludes seeded demos. `GET /hotspots` returns approximate 0.005-degree groups with at least two open non-demo reports, including centre coordinates and report counts. It does not classify civic risk.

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

## Discovery and activity

| Method and path                                   | Behavior                                                                                    |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `GET /health`                                     | API process health; does not claim database/provider health                                 |
| `GET /cities`                                     | Supported city records and centres                                                          |
| `GET /home`                                       | City-specific real activity totals and featured/demo-labelled content                       |
| `GET /issues`                                     | City-scoped reports; optional `category` and `state=open,resolved,all`; currently latest 60 |
| `GET /issues/nearby?lat=...&lng=...`              | Up to five nearby reports within 450 metres; optional category                              |
| `GET /issues/:slug`                               | Report, timeline, related missions, nearby reports and viewer state                         |
| `GET /organisations` / `GET /organisations/:slug` | Discovery/profile and organisation's issues/missions                                        |
| `GET /missions` / `GET /missions/:slug`           | City missions/details and viewer participation                                              |
| `GET /campaigns/:slug`                            | Budget, simulated contributions and current viewer contribution                             |
| `GET /feed`                                       | Recent public organisation updates for the city                                             |
| `GET /resource-requests`                          | Public material/skill requests and pledged quantities                                       |
| `GET /insights`                                   | Database aggregates by category/status/neighbourhood/month; excludes demo data              |
| `GET /activity`                                   | Signed-in user's reports, missions, contributions and organisations                         |
| `GET /notifications` / `POST /notifications/read` | Private notifications and mark-read action                                                  |
| `GET /integrations`                               | Availability flags and the intentionally public, referrer-restricted Maps browser key       |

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
- `GET /media/*`: unpublished media requires ownership; published civic references remain public. R2/S3 images return a non-cached 302 to a bounded signed GET URL. Local processed images remain read-through. Legacy local `/uploads` URLs remain public compatibility paths.

OpenAI image jobs use the Responses API with inline processed images and a strict JSON Schema. Results record provider/model/settings revision. SMTP sign-in delivery uses Nodemailer with TLS on external/production connections. Failed delivery removes that request's login code; it never returns a development code as an error fallback.

Authentication routing: `POST /auth/verify` accepts optional `next` and returns `{user:{name,onboarded,admin},redirectTo}` after verifying the code. The administrator flag comes only from the server allowlist; client-supplied admin flags are ignored. Google callback uses the same shared destination rule. Admins skip required community onboarding without pretending it is complete; citizens retain their onboarding/return-path flow.
