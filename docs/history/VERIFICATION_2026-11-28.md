# Historical verification notes

Archived on 28 November 2026. These are observations from earlier implementation phases, not current deployment status or instructions. See [the current testing guide](../TESTING.md).

## Organisation membership, 28 November 2026

[Membership flows](../ORGANISATION_MEMBERSHIP.md) have dedicated isolated API coverage for invitation consent before/after signup, matching recipient identity, pending access denial, owner-only review, manager/member/platform-admin denial, expiry, revocation, withdrawal, duplicate decisions, concurrent approval, cross-path role safety, ownership transfer and stale role revisions. Creation-limit checks assert that rejected operations produce no notifications. The loopback SMTP regression delivers to an unregistered recipient and checks cancellation plus existing and later email opt-outs. Other organisation suites now establish team membership through invitation and acceptance instead of immediate access grants.

Disposable browser checks covered owner Team navigation from a notification-style link, invitation form validation, mobile owner approval, recipient acceptance and workspace access, public-profile applications, request submission and withdrawal. The 390px views had no horizontal overflow. These checks used synthetic accounts and an isolated schema, with email providers disabled; no production records or real recipients were changed.

The additive `0018_organisation_membership.sql` migration is registered in the production journal, included in readiness and exercised by the real isolated migrator and deployment contract tests. Existing seed content and memberships remain untouched.

Membership follow-up regressions cover URL-driven Team/Overview navigation, government/member section restrictions, visible-only refresh and cleanup, and cursor paging through 101 invitations and 105 requests with microsecond timestamp ties. The API checks reject malformed or cross-list cursors, preserve account isolation and return members, revision and owner-only pending proposals together. Browser verification confirmed that the Team shortcut returns correctly, remote acceptance updates the owner's screen without a page reload, and a later-page invitation can be accepted on a 390px viewport. Previous/Next controls operate independently of the other list, and page changes move keyboard focus to the loaded content.

## Input feedback, issue order and navigation

Shared form controls expose length limits and custom inline validation, error summaries, invalid-state highlights and focus/scroll recovery. Coverage includes restored/trimmed values, required checkboxes, numeric bounds, code/email formats, nested API errors and upload validity. The real profile API regression checks `details.bio` paths while retaining legacy flattened errors and excluding submitted values.

Issue pagination tests cover 90 reports with microsecond timestamp ties, active-first ordering across the 60-item boundary, separate Open/Resolved filters, old slug bookmarks, forged cursor validation and a boundary report changing status between requests. Stored reports are not rewritten.

Disposable browser fixtures exercised a short resolution note and successful independent verification, administrator reopening and active-first discovery, short profile names, nested server errors while fields were disabled, HTTPS link errors and removal recovery, required photo feedback, coordinate bounds and invalid login email. Header checks covered 320, 390, 640, 768, 1024 and 1440px widths, account-menu logout and guest/member mobile navigation. No production account or seeded data was modified by these checks.

Local checks passed: 115 API tests, eight deployment tests, 35 local provider requests, formatting, all configured type checks and the production web build. After the final nested string-list mapping review, all 52 web tests passed. The real profile error-contract check was also rerun after adding its nested-path assertions.

## Normal records and notifications, 28 November 2026

Seeded records use ordinary counts, discovery, ownership and workflows without changing seed scripts or stored content. Tests compare home/list/insight totals, preserve data snapshots, exercise normal moderation and independent resolution checks, and read bundled photos through the real worker against local OpenAI simulation.

Notification tests use disposable schemas and loopback SMTP. They check no historical email backfill, account isolation, totals above 50, read watermarks, transactional rollback, actual report-to-resolution recipients, independent concurrent worker connections, opt-out, retry/recovery, expiry and simulated Resend idempotency. Client-store tests cover stale polls and account changes. See [notification operations](../NOTIFICATIONS.md).

The release-contract suite also requires every SQL migration to appear exactly once in the ordered production journal. The migration regression runs the actual journal-based Drizzle migrator twice in a disposable namespace, verifies readiness and confirms that notification inserts create delivery jobs. This catches migrations that direct SQL fixtures would apply while production would skip them.

Validation passed: formatting, all type checks, 47 web tests, 109 API tests, 35 local OpenAI/R2 requests and the production build. The additional Resend review regression also passed in the focused 10-test notification suite. Desktop and 390px mobile browser acceptance confirmed individual reads, mark-all, a subsequent unread badge, no horizontal overflow and persisted email preferences. No production content or real email recipient was used for these tests.

Run from the repository root on Node 24 or newer:

```powershell
pnpm typecheck
pnpm --filter @urbankind/api test
pnpm format:check
pnpm build
```

The lifecycle test creates a uniquely named PostgreSQL schema and a private test upload directory, applies the real migrations there, exercises the actual Fastify routes and database writes, and removes only those test artifacts. The configured database user therefore needs schema-creation permission. Production data is not used as fixtures.

Coverage includes account creation/onboarding/sign-out, code cooldown, safe return paths, area isolation, reporting outside the browsing area, deterministic new areas, invalid world coordinates, home-location preservation, Google address-component parsing/provider failure, seeded-record parity and derived hotspots, organisation ownership/review, issue adoption, mission capacity, image decoding/ownership, independent resolution verification, concurrent duplicate contributions, resource over-pledging, CSRF-origin checks, admin denial and unavailable AI.

## Provider simulation

Run the local stand-in in one terminal:

```powershell
postman simulation run postman/simulations/vision.sim.yaml --port 9083 --no-history --output ndjson
```

In another:

```powershell
$env:SIMULATION_URL='http://127.0.0.1:9083'
pnpm --filter @urbankind/api test
```

The OpenAI and direct-R2 test groups are explicitly skipped without `SIMULATION_URL`. With the simulation running, they send real HTTP requests through the adapters and S3 SDK. OpenAI fixtures check inline image input, strict schema and `store:false`; success, 503, 429, refusal, incomplete output and invalid output are exercised. R2 fixtures verify SigV4 with dummy credentials and synthetic bytes, including type/length signature binding, upload completion, ownership, image decoding, idempotency, immutable final keys, signed download tampering, ticket expiry/limits and cleanup. No data goes to live OpenAI or Cloudflare services.

The active OpenAI and R2 mocks are hand-written contract subsets based on official provider documentation; their reusable OpenAPI summaries are in `postman/specs`. The old Gemini adapter/fixtures were retired. Published-owner mock search was skipped because the CLI was signed out; Orbit DNS was unavailable, so official OpenAI, Cloudflare and Nodemailer documentation supplied the contracts. The SMTP fixture uses a local TCP SMTP server to exercise actual Nodemailer delivery and rejection without sending external email.

## Browser checks

The visitor/map phase adds four `apps/web/test/map-markers.test.ts` checks to `pnpm check`: zoomed grouping versus separation without losing records, coincident coordinates preserving 60 reports, unpublished/invalid-coordinate exclusion and finite polar coordinates/status treatment. Browser checks against a disposable fixture covered public navigation, unchosen-location Everywhere results, manual selection of an empty Pune view, Everywhere recovery to populated Mumbai, clustered circular images and previews on both real Google Maps and Leaflet, Enter/Space activation and Escape focus return, and 390px layouts without horizontal overflow. A synthetic discovery outage displayed the retry state rather than empty activity. All six protected page families redirected guests, an invalid cookie was rejected, login returned to settings on the same origin, and a non-admin received 403 at `/admin`. Live device-location permission was not granted during QA. Production data was not used as fixtures.

`report-publication.test.ts` checks private submission ownership, guest/other-account denial for details and both image routes, discovery/totals exclusion, manual approval/rejection and self-confirmation denial. With the local provider simulation it exercises actual worker HTTP calls for matching evidence, irrelevant evidence, personal-data flags, provider failure and late results after admin rejection. The mock's context check rejects a worker request missing the submitted title/description/address. These prove application routing and publication policy, not live model accuracy or factual image location. Upgrade coverage preserves existing valid reports and withholds previously flagged irrelevant evidence.

Disposable browser checks at desktop and 390px mobile verified the icon category dropdown, pending animation, irrelevant-report message, publication success, absent owner confirmation prompts, and logout through mobile navigation followed by guest-only account content. Cause choices were saved, changed and reloaded with the existing custom entry preserved. Test previews and their schemas were stopped and removed after verification.

The second review adds `review-safety.test.ts` to the existing isolated suite. It proves stale public-profile snapshots cannot undo a newer private setting, concurrent profile saves conflict, multiple campaigns preserve one mission row and correct signup totals, and a signup actually waiting on another database session's row lock is rejected after completion. Cleanup tests hold three permanently failing file deletions ahead of a fourth eligible image, verify the fourth progresses, then make the failed images retryable and verify recovery. Upgrade tests check the additive profile revision and cleanup schedule defaults on pre-existing records.

Browser checks with disposable accounts and synthetic photos confirmed: submit and file controls are disabled during photo processing; an invalid replacement preserves the old preview and blocks sharing; explicit discard restores submission; an old public-profile tab receives a visible conflict after another tab makes it private; and explicit reload restores the saved private settings and clears stale edits. No report was submitted to production. The fixture schema and owned files were removed afterward.

Check desktop, 850px tablet and 390px mobile widths. Verify the custom picker search, map/coordinate fallback, permission-denial message, Escape/focus return, persistent location, optional onboarding and Everywhere discovery; confirm headers/content share inner edges at 1920px and grids have no staggered panel margin; navigation remains available; signup returns through onboarding; report steps remain in reading order; organisation forms surface API permission errors; and empty/unavailable states are understandable. Real Google consent, email delivery, Google Maps billing/key restrictions and S3 connectivity require configured accounts and remain separate live acceptance checks.

## Location and layout verification â€” 26 November 2026

- Isolated API/database tests cover reports outside the browsing area, new coordinate areas, invalid coordinates, unchanged profile home, cross-base adoption/mission creation, Everywhere discovery, seeded-record parity and derived hotspots. Google response-component extraction and provider failure use a synthetic fetch fixture; no live Google call is claimed.
- Browser checks completed at 1920px, 1280px, 850px and 390px: equal header/content edges; custom community search and coordinate lookup; focus entering search and returning on Escape; persistent choice after reload; email signup through location onboarding; Chennai home preference retained while browsing Mumbai; reporting layout; role-aware navigation; mobile access to all public sections; and clean support/settings screens. The disposable browser-check account was removed after sign-out.
- Type checks, source/documentation formatting and an isolated Next production build passed. `.next-build` was used so the existing development server was not interrupted.
- Live browser device-location permission and Google's billed Places/Geocoding services still need acceptance on the configured deployment. Permission denial and timeout offer the search/map fallback in code; live device permission was not granted during automated checks. Maps and geocoding keys were not supplied.

## OpenAI, SMTP and R2 integration verification

The isolated integration suite checks admin denial, strict secret-free settings, model/TTL bounds, stale-save conflicts, audit records, immediate AI pause, actual SMTP protocol delivery and failed-delivery code cleanup. With `SIMULATION_URL` it also submits a processed R2 image into a real report and runs the real database-backed worker through the OpenAI stand-in, then checks stored analysis provenance.

An opt-in browser fixture is available at `apps/api/test/preview.ts`. It creates only a random `uk_test_*` schema, uses dummy provider credentials with the localhost simulation, and exposes a temporary API on 4101. It requires `PREVIEW_INTEGRATIONS=true`; stopping it drops only its schema and synthetic photo. A built frontend can use API_URL=http://127.0.0.1:4101 on a separate port. The preview's test-only stop endpoint is not part of production routes.

Browser QA verified admin login, integration controls on desktop/mobile and saving a changed output budget using the isolated preview. The browser file-chooser automation stalled before attaching the synthetic image, so a complete browser file-upload run is not claimed. The full HTTP upload/finalization/report/worker/download path passed against stand-ins. Live R2 CORS, SMTP TLS/provider delivery, OpenAI account/model access and real image-analysis quality remain deployment acceptance checks.

Final integration run: all 26 tests passed with SIMULATION_URL set, with no skipped tests. The local simulation recorded 27 routed OpenAI/R2 requests, including signed-header failures and signed download tampering. The isolated preview API/frontend and simulation were stopped; its temporary schema and synthetic photo were removed. The original local API remained healthy.

Admin route guard verification (27 November 2026): unauthenticated and forged-session requests to the running `/admin` route returned HTTP 307 to `/login?next=%2Fadmin` with private/no-store caching. Guest `/admin` and `/admin/integrations` API requests returned 401. The route no longer renders the app shell as its guest access-denied screen.

Admin onboarding regression verification (27 November 2026): isolated OTP sign-in returned `/admin` for a verified allowlisted first-time admin while leaving `onboarded=false`; a submitted client admin flag did not grant privileges. A separate built preview confirmed HTTP 307 from admin `/onboarding` to `/admin`, HTTP 200 for admin `/admin`, HTTP 200 for explicitly selected `/onboarding?mode=community`, and citizen onboarding plus HTTP 403 on `/admin`. Both Google and OTP use the shared destination policy. Preview fixtures were removed after checking.

## Custom dropdowns and scrollbars â€” 27 November 2026

All 15 application selects use a shared accessible combobox/listbox component; a clipped native backing field preserves form names, required validation and disabled fieldsets. Menus render outside panels, stay within viewport edges and scroll internally without moving the page. Page, navigation, dialog and dropdown scrollbars share the green theme; forced-colour preferences retain system colours.

Browser verification covered mouse selection, arrow/End navigation, type-to-search, Enter, Escape, Tab and outside-click dismissal. At 1280px and 390px, report and admin menus fit the viewport without horizontal overflow. An isolated admin fixture saved and reloaded model/image-detail choices; a community form submitted and retained the volunteer role. No live provider settings were changed. The disposable schema and upload fixture were removed after verification. Web/API/shared/database type checks, formatting, the 11 lifecycle checks and an isolated production build passed.

## Local validation pipeline â€” 27 November 2026

`pnpm check` (also `node scripts/check.mjs`) now runs formatting, all four configured TypeScript projects, the local Postman simulation, every API test and an isolated Next.js production build. The first full local run passed all eight gates in approximately 59 seconds: 26 tests passed, none skipped, and the simulation recorded 7 OpenAI plus 20 R2 requests. Synthetic schemas/uploads were cleaned by the suites; the owned simulation stopped before the build. Unknown arguments and an overlapping check returned nonzero without disturbing the active run. A temporary malformed formatting fixture returned exit 1 and stopped before any type/database/build gates; the fixture was removed. Hook line endings were checked as LF and Git for Windows accepted its shell syntax. The documented `pnpm check:quick` entry point passed as well. No hosted workflow, Git repository, remote or hook activation was created.

See [LOCAL_CHECKS.md](../LOCAL_CHECKS.md) for prerequisites, reports, the optional pre-push hook and the distinction between local checks and centrally enforced CI. The proposed community/profile/government features remain planned in [COMMUNITY_AND_PROFILES_PLAN.md](../COMMUNITY_AND_PROFILES_PLAN.md).

## Deployment preparation â€” 27 November 2026

The full local pipeline passed 27 tests with no skips, all configured TypeScript projects, formatting and the production build after adding loopback-only trusted-proxy handling. The new regression covers IPv4/IPv6 loopback forwarding, rejection of forwarding from untrusted peers and forged address chains. The deployment Bash script and Actions shell block passed Ubuntu Bash syntax checks; workflow structure checks confirmed manual/main-only execution, read-only contents permission, serial deployment and strict SSH host verification. PM2 configuration was evaluated against a synthetic environment and verified to define three processes with production defaults and the expected ports/build directory. Staged files excluded real environment files, uploads, installed dependencies and build artifacts; configured credential values were checked without printing them.

The workflow and server release script have not yet been run against the real server. Live SSH, migrations, PM2 activation/rollback, Nginx/TLS, provider credentials and public-domain acceptance require the prepared server and Actions secrets. The workflow was prepared as described in [DEPLOYMENT.md](../DEPLOYMENT.md); no automated deployment is triggered by pushing it.

## Artifact-only delivery correction â€” 27 November 2026

The source-building VM deployment has been replaced by independent CI and manual artifact activation workflows. Local validation passed formatting, all configured types, 27 application/provider tests with no skips, the normal production web build, compiled API/library builds and four delivery-contract tests. The contract tests reject runtime/architecture/glibc mismatches and unsafe production settings, ensure no package install/build/test commands exist in VM activation, and ensure deployment remains manual and consumes successful trusted CI output. YAML structure and embedded Bash syntax were checked locally.

Standalone packaging is a Linux CI build target (`NEXT_STANDALONE=true`); ordinary Windows builds remain supported without requiring elevated symlink privileges. The new sealed-artifact boot test and complete runner workflow require observed Linux CI verification, recorded below when available. No deployment has been requested or triggered while making this correction, and no VM operations form part of validation.

Observed Linux verification: [CI run 45900504941](https://github.com/gajendraxdev/urbankind/actions/runs/45900504941) passed for commit `c204190b80a3d8cc2f8ecafa37c2d1feb8cd29d8` in 2 minutes 27 seconds. Formatting, types, all 27 application/provider tests, four deployment-contract tests, the standalone web build and compiled API/library builds passed. The production package passed source/secret/link checks; pnpm's workspace self-reference and Next.js absolute dependency links were rebased into the artifact. The extracted archive applied its compiled migrations twice, booted the API, worker and web server, and passed proxy/database/static-asset checks outside the checkout. The successful run published the approximately 37 MB `urbankind-runtime` artifact for Linux/x64 and Node 26. The provider simulation CLI is pinned to 1.83.0 because 1.94.0 changed the simulated R2 HEAD response and broke the upload contract test.

No VM activation was tested or requested. The latest deployment run remains the previously cancelled run `45894220516`; this correction ran CI only. Architecture/glibc compatibility with the recovered VM, live migrations, PM2 activation/rollback and public-domain acceptance remain deployment-time checks.

## Profile publication phase â€” 27 November 2026

The full local pipeline passed formatting, all configured TypeScript projects, 36 application/provider tests with no skips, and the production Next.js build. The nine added profile checks cover private defaults, exact public response allowlists, account/location privacy, explicit link publishing, unsafe/misleading link destinations, avatar ownership, both `/media` and legacy `/uploads` authorization, organisation owner/member boundaries, complete profile/contact editing, identity-review invalidation/audits, and compatibility for referenced legacy civic photos. Provider tests recorded 27 local simulated OpenAI/R2 requests; no live provider credentials or deliveries were used. The compiled API/library builds and four deployment-contract checks also passed.

An isolated browser fixture verified personal publication with keyboard selection, approximate-community opt-in, individual link publishing, organisation editing/save/reload, and public contact/link presentation. At 390px mobile and 1280px desktop, observed profile screens had no horizontal overflow. Public profile and organisation views rendered the uploaded synthetic image and appropriate published details; the observed browser console contained no errors. Preview services stopped and their owned database schema/upload fixtures were removed. The normal application database and production server were untouched.

The additive migration is `0005_groovy_solo.sql`, generated with Drizzle alongside its schema snapshot/journal. It was applied only inside disposable test/preview schemas. Apply it through a future tested release before using these profile features in a normal environment. This phase remains local and has not been pushed or deployed; Linux artifact packaging for this new revision is not claimed by these local checks. Comments, abuse/link moderation and government workflows remain planned in the delivery document.

## Review regression fixes â€” 27 November 2026

Regression coverage exercises bounded unauthenticated validation, stale organisation edits, stale identity approvals after resubmission, repeat verification after reopening, old-orphan cleanup, private-avatar/draft retention, failed deletion retry, and a two-connection attachment/cleanup race. An upgrade test starts at migration 0005 with existing profiles, organisation data, civic image metadata and a verification row, then applies the new migrations and checks preserved public IDs, private defaults, review counters, retained images and independent history across two resolution rounds. Release-retention tests protect current/previous targets and unrelated folders.

An isolated browser preview held an image upload open: Save remained disabled and the previous photo remained visible until completion, after which saving succeeded. A synthetic `/me` outage kept the signed-in workspace visible with an actionable retry notice; restoring the service and retrying cleared it. A delayed organisation response did not overwrite the selected organisation, and switching reset the active section. Expiring the test session while composing a report redirected to login, then restored its exact text, location/category and photo after email-code sign-in. No report was submitted to production. Preview services and their owned schema/upload fixtures were removed.

Zod is upgraded to 4.6.7, Drizzle ORM to 0.45.2, and PostCSS is overridden to 8.5.33. The production dependency audit reports no known vulnerabilities. The full local pipeline and compiled runtime/deployment checks are recorded in the task result. These changes remain local; Linux artifact packaging, live provider readiness and production activation for this revision are not claimed.

## Community and authority acceptance — 27 November 2026

The full local pipeline passed 4 map tests and 59 API/provider tests (63 total), with no skips, plus formatting, TypeScript and a production Next.js build. New isolated suites exercise public/private discussions, one-level replies, author ownership, stale edits, removal/restoration, locks, manager boundaries, abuse snapshots, Unicode content, pagination, rates, notification preferences, members-only links, blocked destination reuse, explicit republishing, authority approval, scope restrictions, assignment, owned evidence, independent verification, reopening, staff privacy, identity invalidation and suspension. Tests create disposable `uk_test_*` schemas and local photos, never real authority applications or provider credentials.

Browser acceptance used synthetic local accounts/content. At desktop and 390px mobile sizes, a visitor could read a thread and follow sign-in back to it; a participant posted, edited, removed/restored and replied with visible edited/context states. Notification opt-out was reflected in the saved UI. Admin review removed a reported comment from the open queue. The authority workspace displayed assigned work, published progress and supported keyboard selection of eligible reports through the custom picker. Organisation feed updates opened their discussion page. API tests cover completion/verification/reopening and private evidence boundaries; this does not establish any real municipal integration or live authority identity.

## Four review regressions — 27 November 2026

The review fixes add coverage for blocked destinations in the organisation website field (including clearing matching URLs and preserving unrelated replacements), one-snapshot publication of approved authority scope under a forced resubmission interleaving, reassignment of open authority work after separate NGO verification, and visitor presentation during failed account checks. Guards still reject closed authority assignments, competing authorities and new assignments on resolved reports. The standard check runner now discovers every web test file, including public-session regressions.

Validation: 6 web tests and 60 API/provider tests, formatting, TypeScript, production Next.js and compiled API/shared/database runtime builds. An isolated HTTP acceptance fixture forced `/me` to return 503 while public discovery stayed healthy: `/explore?scope=everywhere` and `/city?scope=everywhere` returned 200 with their public report; `/settings`, `/workspace` and `/admin` returned 503. This confirms public fallback does not bypass protected-route authentication. The fixture's random schema, test media and preview servers were cleaned up. No production data, credentials or deployment were changed.

## Organisation and discovery review fixes, 28 November 2026

The isolated regression suite pauses seven organisation write operations before their transaction, removes the caller's manager membership, then verifies that every resumed operation rejects access without writing. Revision tests preserve stale-write protection while proving that team changes and profile edits no longer invalidate one another. Mission discovery tests place a future event behind 65 newer archived events and check independently bounded archive pagination.

Collection refresh tests cover older loaded records, new arrivals, server-provided first pages, duplicate boundaries, failed requests and non-advancing cursors. Browser acceptance used synthetic local accounts to withdraw a pledge on item 31 without losing that card or success feedback, page through 35 archived missions while an upcoming event remained visible, retain and save a profile draft after removing a team member, and recover explicitly from a genuine two-tab profile conflict. No production data or external provider accounts were used.

Validation passed: 39 web tests, 85 API/provider tests, seven deployment contract tests, formatting, all configured TypeScript checks, the production web build and the shared/database/API compiled runtime (which includes the worker entry point). Migration `0015_organisation_team_revision.sql` was applied to isolated test schemas and the verified localhost UrbanKind database. Production activation remains a separate action.

## Google profile photos, 28 November 2026

The credential-free OAuth regression generates and signs a synthetic Google ID token, supplies mocked token/certificate/photo responses, and exercises the real callback. It checks nonce rejection, owned private image import, image outages that preserve successful sign-in, manual replacement/removal, and a manual-upload/import race. Other checks reject unsafe image URLs, oversized or malformed bodies, and private avatar exposure in discussion roots/replies/pagination. Imported image bytes use the existing decode and metadata-stripping pipeline. No real Google account, email or cloud image request was used.

Validation passed: 39 web tests, 90 API/provider tests, seven deployment contract tests, formatting, all configured type checks, the production web build and compiled shared/database/API runtime. Synthetic browser acceptance confirmed imported photos in navigation and comments, manual upload/save updating account avatars immediately, the activity and public-profile portraits, and clean initial fallbacks after an unavailable image. Migration `0016_profile_photo_source.sql` was applied only to isolated schemas and the verified localhost UrbanKind database. These changes are local until separately committed and deployed.

## Profile editing UX, 28 November 2026

Settings now places personal content under Edit profile, visibility under Privacy, and owner-only projection under Preview profile. The scoped API regression checks authentication, owned-photo attachment, idempotent retries, conflicting photo choices, independent content/photo/privacy changes, stale same-scope edits, strict input boundaries, atomic validation, session-name updates, private preview access and manual removal preference. Upload tests check preparation, transfer and processing callbacks against mocked responses, including failures. Old Profile/Public profile bookmarks retain their Edit profile destination.

Browser acceptance used a disposable `uk_test_*` schema and synthetic 90×900, 80×1000 and 1200×90 images. At 390×844 mobile size and 1280×900 desktop size, visible avatar images matched their fixed frame dimensions with no horizontal overflow. Save remained reachable above mobile navigation and on desktop. A held photo save kept the previous photo visible while an independent bio draft saved successfully. An injected 503 exposed a clear retry; retry reused the uploaded object (two uploads for three attachment attempts). Removal persisted automatically, privacy controls stayed outside Edit profile, and a private account preview did not publish the account. Preview services and their schema/media fixtures were removed; seed data and demo behavior were not changed.

Validation passed: 42 web tests, 91 API/provider tests, seven deployment contract tests (140 total), formatting, configured type checks, the production web build and compiled shared/database/API runtime. The final accessibility/layout/error-message adjustments also passed a fresh web build and targeted web tests. No migration or provider configuration is required for these settings changes. Production remains unchanged until a separate release.
