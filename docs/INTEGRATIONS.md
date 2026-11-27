# Provider configuration

Copy `.env.example` to the repository-root `.env`; preserve your existing database credentials. Restart the API and worker after changing settings. Public settings contain profile preferences rather than deployment status. Google Maps' browser key is intentionally delivered to the browser and must be restricted by referrer and API.

## Email and Google accounts

- For local development, `DEV_AUTH=true` shows an explicitly labelled local code. No email is sent. Production ignores this setting.
- Configure SMTP email as described below (or the optional Resend adapter). With no selected transport configured and development sign-in disabled, requesting a code returns a clear 503.
- Create Google OAuth credentials of type **Web application**. Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` and the exact `GOOGLE_REDIRECT_URI`. For local use the callback is `http://localhost:3000/backend/auth/google/callback`. Configure the consent screen and test users as required by your Google project.
- Production needs an HTTPS `WEB_ORIGIN` and a matching registered callback. Do not put OAuth or email secrets in `NEXT_PUBLIC_*` variables.
- Add your existing account email to `ADMIN_EMAILS` to access `/admin`. Signup preferences cannot grant administrator access.

References: [Google OpenID Connect](https://developers.google.com/identity/openid-connect/openid-connect), [web-server OAuth](https://developers.google.com/identity/protocols/oauth2/web-server), [Resend email API](https://resend.com/docs/api-reference/emails/send-email).

## Maps and location search

Enable **Maps JavaScript API** and **Places API (New)** in a billed Google Cloud project. Set `GOOGLE_MAPS_BROWSER_KEY`, restricted to your frontend's HTTP referrers and those APIs. Configured maps and the new Places search widget use Google together. Without configuration, maps and manual pins use Leaflet/OpenStreetMap.

Set a separate **server-only** `GOOGLE_GEOCODING_API_KEY` with Geocoding API enabled, API restrictions and your deployed server's IP restriction. This key reverse-geocodes coordinates into locality, region, country and neighbourhood; it is never returned by `/integrations`. The adapter reads typed address components rather than parsing formatted address strings. Calls have a six-second timeout. Missing locality, quota/auth errors, no results or provider outages fall back to an explicitly approximate nearby community or coordinate area; submitting reports remains possible. Addresses and neighbourhood names remain editable.

The custom location picker requests device location only after the user clicks **Use my current location**. Denial/timeouts lead to place search or map/coordinate entry. Location setup is optional during onboarding. HTTPS is required in deployed browsers; localhost also supports geolocation. Browser Places and server reverse geocoding are independent integrations and each needs its appropriate key and enabled API.

References: [Maps loader](https://developers.google.com/maps/documentation/javascript/load-maps-js-api), [Place Autocomplete](https://developers.google.com/maps/documentation/javascript/place-autocomplete-new), [Google reverse geocoding](https://developers.google.com/maps/documentation/geocoding/requests-reverse-geocoding).

## OpenAI and the worker

Set `OPENAI_API_KEY` in the API and worker environment. This uses the OpenAI API, not a browser ChatGPT login. Default `OPENAI_MODEL` is `gpt-4.1-mini`; `OPENAI_ALLOWED_MODELS` limits which model IDs admins may select. The approved models must support image input, Responses and structured JSON Schema output. Add deployment-approved models to the allowlist deliberately; account access and model quality still need live validation.

Admins use **Administration → Integrations** to enable/pause analysis, choose an approved model, set image detail and bound output tokens (400–3000). The worker reads these settings before its next claim. It uses the Responses API, processed inline image bytes, `store:false`, strict schema validation and a 30-second timeout. Refusals, incomplete responses, rate limits and other failures stay recoverable in the durable queue, with at most three attempts. Suggestions do not certify a report or physical resolution. No Gemini credentials are used.

`pnpm dev` runs the worker, or run `pnpm --filter @urbankind/api worker`. `OPENAI_API_BASE_URL` is a trusted server-only test/proxy override; leave it unset for OpenAI. Do not point a live key at an untrusted endpoint. Secret keys are never stored in admin settings or returned by the API.

References: [OpenAI quickstart](https://developers.openai.com/api/docs/quickstart), [image inputs](https://developers.openai.com/api/docs/guides/images-vision), [structured outputs](https://developers.openai.com/api/docs/guides/structured-outputs), [GPT-4.1 mini](https://developers.openai.com/api/docs/models/gpt-4.1-mini).

## SMTP email with Nodemailer

Set `EMAIL_PROVIDER=smtp`, `EMAIL_FROM`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER` and `SMTP_PASS`. Use the credentials and verified sender supplied by your transactional SMTP service. Nodemailer connects to that service; it does not provide an email delivery account itself. Use `SMTP_SECURE=true` for implicit TLS, normally port 465; use false for STARTTLS, normally port 587. External and production SMTP require TLS and authenticated credentials. Only a non-production loopback SMTP test server can run without TLS/authentication. Certificate validation is not disabled.

The admin integration panel selects SMTP, the optional Resend adapter, or disabled email. SMTP endpoint/password and sender changes stay in deployment environment variables. Restart the API after changing these. An SMTP failure removes that request's code and does not return a development code, even with local auth enabled. Local codes are used only when no selected email adapter is configured and `DEV_AUTH=true` outside production.

For the optional Resend adapter, set `RESEND_API_KEY`, `EMAIL_FROM` and select Resend in admin (or set `EMAIL_PROVIDER=resend` before any admin override exists).

Reference: [Nodemailer SMTP transport](https://nodemailer.com/smtp).

## Cloudflare R2: signed upload and download

1. Create a private R2 bucket and a bucket-scoped object read/write token. Keep public bucket access disabled.
2. Set `STORAGE_PROVIDER=r2`, `R2_ACCOUNT_ID`, `R2_BUCKET`, `R2_ACCESS_KEY_ID` and `R2_SECRET_ACCESS_KEY`. `R2_ENDPOINT` optionally overrides the account endpoint; omit it for the standard Cloudflare endpoint. The SDK uses region `auto`.
3. Add this bucket CORS policy for local use. Replace/add exact HTTPS frontend origins for deployment; do not use a wildcard for convenience.

```json
[
  {
    "AllowedOrigins": ["http://localhost:3000", "https://urbankind.thesudoer.com"],
    "AllowedMethods": ["PUT", "GET", "HEAD"],
    "AllowedHeaders": ["Content-Type"],
    "ExposeHeaders": ["ETag"],
    "MaxAgeSeconds": 3600
  }
]
```

4. Add a bucket lifecycle rule deleting objects under `incoming/` after one day. A signed PUT can be replayed until it expires; the server deletes staging objects after completion and the worker cleans expired tickets, but the lifecycle catches late reuploads and cleanup outages. Keep the worker running even with AI disabled.
5. Restart the API and worker. Under **Admin → Integrations**, enable direct uploads and choose bounded upload/download lifetimes (60–300 and 60–900 seconds respectively).
6. Test upload, server completion and download with your real bucket/origin. The bucket must permit object read, write and delete for the server token. CORS permits browser access; it does not replace signature validation.

If a browser PUT fails with a network/CORS error, check that the exact frontend origin is allowed, `PUT` is included, and `AllowedHeaders` explicitly includes `Content-Type`. An empty Allowed Headers field blocks the JPEG upload preflight. Save the policy and try a fresh upload rather than replaying an old signed URL. A valid bucket credential check does not prove browser CORS is configured, and a server-side upload simulation does not test the browser's CORS enforcement.

The browser receives only a short-lived PUT for a random temporary key. Content type and length are signed; the browser supplies its native Content-Length automatically. Completion validates and normalizes bytes before returning a final owned key. Reports, organisation images and completion evidence all use this shared path. Image requests for referenced public evidence redirect to a short-lived signed GET. Unpublished R2 images require the uploading account. Do not use civic media endpoints for private identity documents.

Local storage remains the development fallback. Existing generic S3 records use `STORAGE_PROVIDER=s3` and the `S3_*` settings. Keep each provider's bucket/endpoint stable after storing records, or perform a deliberate data migration; changing deployment credentials is not an automatic image migration.

References: [R2 presigned URLs](https://developers.cloudflare.com/r2/api/s3/presigned-urls/), [R2 CORS](https://developers.cloudflare.com/r2/buckets/cors/), [S3 compatibility](https://developers.cloudflare.com/r2/api/s3/api/).

## Admin settings and rollout

Apply migrations before starting the upgraded API. Sign up normally and place your account email in `ADMIN_EMAILS` on the server, then restart the API. The **Integrations** admin tab exposes only non-secret settings and credential-presence flags. Changes are audited and protected against stale saves. API/worker instances share settings through PostgreSQL; environment secrets must be supplied consistently to every instance. In-flight AI requests may finish after analysis is paused.

## Payments

Contributions remain deliberately simulated. No card details are collected, no payment API is called, and no financial settlement is claimed. Resource and skills contributions are pledges rather than proof of delivery.
