# Testing and verification

This guide describes the current checks. Earlier phase-by-phase observations are preserved in the [historical verification log](history/VERIFICATION_2026-11-28.md); its deployment statements and test counts describe those earlier revisions.

## Full local checks

Use Node 24 or newer, the pnpm version pinned in `package.json`, the Postman CLI version pinned in CI, and a local PostgreSQL test database whose user can create schemas.

Run from the repository root:

```powershell
pnpm check
pnpm test:deployment
pnpm build:runtime
```

`pnpm check` verifies formatting, prepared image associations, all configured TypeScript projects, every web regression, the isolated API suites, local OpenAI/R2 HTTP simulation, and a production Next.js build in `apps/web/.next-build`. It starts and stops its own simulation and records results under `.checks`. This local command uses no GitHub Actions minutes.

`pnpm test:deployment` checks artifact validation, activation and release retention. `pnpm build:runtime` compiles the API, worker and workspace libraries. CI additionally packages the Linux runtime and boot-tests the extracted artifact outside the checkout before publishing it. Deployment is a separate manual workflow that consumes that tested artifact; the VM does not install dependencies, build or run tests.

For a quicker check:

```powershell
pnpm check:quick
```

Quick checks cover formatting, prepared image verification and types. They do not replace database/provider tests or the production build.

## Database and file isolation

Tests create randomly named `uk_test_*` schemas, apply the real migrations, and remove their own schemas and synthetic upload directories. Existing application records, seed content and user uploads are not fixtures. `CHECK_DATABASE_URL` can select a separate local test database for `pnpm check`.

Coverage includes authentication and return paths, profile privacy and manual photos, background Google photo imports, reporting and publication, selected-location discovery, SQL pagination, maps, organisation permissions and membership, support simulations, comments, notifications, completion evidence and independent verification. Upgrade tests exercise the ordered production migration journal and readiness checks.

Provider credentials are disabled or replaced with dummy values by the full local check runner. Provider simulations establish adapter behaviour under controlled responses; they do not establish live account configuration, email deliverability, model accuracy or factual photo location.

## Running provider tests separately

Start the local simulation in one terminal:

```powershell
postman simulation run postman/simulations/vision.sim.yaml --port 9083 --no-history --output ndjson
```

In another terminal:

```powershell
$env:SIMULATION_URL='http://127.0.0.1:9083'
pnpm --filter @urbankind/api test
```

OpenAI and direct-R2 tests are explicitly skipped when `SIMULATION_URL` is absent. With the simulation, the real adapters and S3 SDK make loopback HTTP requests using synthetic images and dummy credentials. Coverage includes provider errors, invalid responses, signed uploads/downloads, ownership, image normalization, sibling variants and cleanup. Email tests use loopback SMTP or simulated transport responses and do not send external messages.

The reusable contracts, mocks and evidence are under `postman/specs`, `postman/mocks` and `postman/simulations/vision.context.yaml`.

## Browser verification

Use disposable accounts and an isolated fixture for actions that create records. Check desktop, tablet and 390px mobile layouts, including keyboard access, focus recovery, loading, empty and error states, and horizontal overflow.

For changes to the corresponding workflows, check:

- Visitor discovery, location selection and return-to-login behaviour.
- Independent issue/mission pagination, chronological mission order and complete totals.
- Map filtering, resolved pins, retained pins during failures, retry and successful empty areas.
- Responsive image selection, private-photo access and manual profile-photo changes.
- Comments/replies, account controls, notification badges and organisation permissions.

An opt-in browser fixture is available in `apps/api/test/preview.ts`. It requires the simulation above and creates its own temporary schema and synthetic image:

```powershell
$env:PREVIEW_INTEGRATIONS='true'
node apps/api/test/preview.ts
```

The fixture listens on port 4101. In a separate terminal, run a web preview against it:

```powershell
$env:API_URL='http://127.0.0.1:4101'
$env:NEXT_BUILD_DIR='.next-preview'
pnpm --filter @urbankind/web dev --hostname 127.0.0.1 --port 3100
```

Stop the fixture to remove its schema and synthetic upload. Stop the web preview before removing `.next-preview`. Keep active development builds, environment files and actual upload directories intact.
