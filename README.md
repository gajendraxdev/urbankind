# UrbanKind

**Better cities, built together.** A multi-city civic impact network connecting citizens, volunteers, NGOs, trusts and local organisations.

This is the local TypeScript project. The published `citypulse.hatchable.site` site is a separate deployment. The adjacent `ukc` and `ukl` folders are design references and are not part of this workspace.

## Start locally

Use Node 24+ and pnpm 10.32.1. PostgreSQL must be available; `docker compose up -d` is optional if you already have it installed.

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
# Set DATABASE_URL to your existing PostgreSQL credentials. Do not overwrite an existing .env.
pnpm install
pnpm --filter @urbankind/db db:migrate
# Optional labelled sample records (normal application behavior).
pnpm --filter @urbankind/api seed
pnpm dev
```

For the smaller, labelled dataset on a deployed instance, see [Demo data](docs/DEMO_DATA.md).

Open [the local app](http://localhost:3000) and [API health](http://localhost:4000/health). `pnpm dev` runs the Next.js frontend, Fastify API and separate PostgreSQL-backed image worker. The worker idles until OpenAI is configured (temporary upload cleanup still runs).

Local signup works with explicitly labelled development codes when `DEV_AUTH=true`. Production ignores development auth and requires a configured email provider or Google credentials. Set your existing account email in `ADMIN_EMAILS` to manage reviews and additional cities. Provider setup is documented in [INTEGRATIONS.md](docs/INTEGRATIONS.md).

## What is implemented

- Optional location onboarding, custom place picker, Google reverse geocoding and map-pin fallback.
- Contribute anywhere: reports and missions use their own coordinates, with local/everywhere discovery and derived report hotspots.
- Eight starting communities plus automatically registered locations and admin city creation.
- Email-code accounts, Google OAuth integration, short onboarding, richer personal profiles and opt-in public profile pages.
- Photo reporting, nearby reports, community confirmations and city insights.
- Circular report-photo map pins, zoom-based grouping and accessible previews on Google Maps and Leaflet.
- Public discovery defaults to Everywhere until a location is chosen, with optional location setup and useful empty states.
- Decoded/resized/metadata-stripped images with local or private R2/S3-compatible storage, with validated direct R2 uploads and signed downloads.
- Admin integration controls for approved models, AI enablement, email transport and signed-URL expiry.
- Durable AI image jobs, retry/recovery worker and validated OpenAI suggestions.
- Organisation registration, complete profile editing, logos/covers, public contacts, service areas, ownership, teams and manual identity review.
- Recipient-accepted team invitations, owner-reviewed join requests, membership notifications and owner-only role management. See [membership flows](docs/ORGANISATION_MEMBERSHIP.md).
- Organisation and event Support buttons, mock checkout with retry/cancel/history, owner-controlled support settings and organisation reporting. Verification status and next steps are visible above workspace navigation on mobile. See [support and verification](docs/SUPPORT_AND_VERIFICATION.md).
- Individually published HTTPS social/community links, with server-enforced profile privacy and destination validation.
- Issue adoption, mission creation, capacity-limited volunteering, completion evidence and independent community verification.
- Public organisation updates, unread notification badges, queued workflow emails with account preferences, personal activity, material/skill pledges and budgeted simulated fundraising. See [notifications](docs/NOTIFICATIONS.md).
- Comments and one level of replies on published issues, updates and missions, with author controls, abuse reports, discussion locks, pinned announcements and audited moderation.
- Member-only organisation links, reviewed destination blocking and independent in-app discussion notification preferences.
- Government/public authority applications, manual identity/scope review, staff assignments, completion evidence, independent verification and reopening. Authority coordination is separate from official municipal complaint systems.
- Redesigned public site, citizen application, organisation workspace and admin screens, including mobile/tablet navigation and loading/error/empty states.

External service adapters are implemented but live Google, SMTP/email, OpenAI and R2 accounts require your credentials and provider-side setup. Contributions are simulations: no real payment collection or settlement. Organisation reviews and community checks are manual, not official government certification. Seeded content retains its existing remarks and uses normal counts, discovery and workflows.

## Project structure

```text
apps/web       Next.js routes, shared components and feature modules
apps/api       Fastify routes, access control, domain modules and provider services
apps/worker    Independently runnable image-analysis worker
packages/db    Drizzle/PostgreSQL schema and additive migrations
packages/shared Shared civic types, categories, statuses and city definitions
postman        OpenAI/R2 contract subsets and credential-free HTTP simulation
docs           Architecture, API, integration setup and verification
```

## Checks

Run the full local pipeline with `pnpm check`, or formatting/types only with `pnpm check:quick`. These use your own computer and consume no hosted CI runner minutes. See [local checks and the optional pre-push hook](docs/LOCAL_CHECKS.md). Individual checks remain available:

```powershell
pnpm typecheck
pnpm test
pnpm format:check
pnpm build
```

The lifecycle suite uses a temporary isolated PostgreSQL schema and removes its own fixtures. The live database user needs schema-creation permission. See [TESTING.md](docs/TESTING.md) for provider simulation and browser checks.

## Further context

- [Architecture and product boundaries](docs/ARCHITECTURE.md)
- [API operations and permissions](docs/API.md)
- [Provider configuration](docs/INTEGRATIONS.md)
- [Verification](docs/TESTING.md)
- [Local validation and optional Git hook](docs/LOCAL_CHECKS.md)
- [Planned community communication and profile expansion](docs/COMMUNITY_AND_PROFILES_PLAN.md)
- [GitHub Actions, PM2 and server deployment](docs/DEPLOYMENT.md)

The upgrade replaces plaintext session tokens with hashed tokens; existing browser sessions need to sign in again. Always apply migrations before starting the upgraded API. Store `.env` files and uploads outside source control.
