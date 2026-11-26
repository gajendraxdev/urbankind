# Local validation without hosted CI minutes

UrbanKind uses a local check command and an optional pre-push hook. These checks run on your own computer and consume no hosted CI minutes. The [GitHub Actions CI workflow](DEPLOYMENT.md) also runs build/test/package checks on pushes and PRs. Deployment is separate and manual-only, consuming an already tested runtime artifact; neither CI nor a push can activate the VM. Local checks provide validation, not centrally enforced CI: a developer can bypass a hook and each contributor must enable it themselves. No Postman workspace publication is configured.

## Commands

From this monorepo root, after installing dependencies with the pinned pnpm version:

```powershell
pnpm check:quick
pnpm check
```

You can also run `node scripts/check.mjs --quick` or `node scripts/check.mjs` directly. The runner uses installed project tools and never installs dependencies automatically.

`check:quick` runs formatting and all configured TypeScript projects. `check` additionally starts the existing OpenAI/R2 Postman simulation, runs every API test against isolated database schemas/local SMTP/synthetic provider fixtures, then builds Next.js into `.next-build`. It exits nonzero as soon as a gate fails and stops only the simulation process it started. The application's development servers are left running.

Full checks require Node 24+, installed workspace dependencies, the local Postman CLI (tested with 1.83.1), and a reachable development/test PostgreSQL database. The test database user needs schema-creation permission. Tests apply real migrations only inside their generated `uk_test_*` schemas and remove those fixtures afterwards; the runner does not seed or migrate your application schema. Prefer a dedicated test database, supplied through `CHECK_DATABASE_URL`; otherwise the existing `DATABASE_URL` resolution is used. Never point this at a production database.

The runner clears live integration credentials in its child environment, uses synthetic credentials inside the tests, and starts the simulation on an automatically selected free loopback port. It requires the provider simulation instead of silently skipping those tests. No OpenAI, R2, Google, SMTP-provider or Postman API key is required for these checks. Your `.env` is not modified.

Reports go into ignored `.checks/`: `latest.json` lists individual gates and outcomes; `provider-simulation.ndjson` records the local mock requests. Console output contains test/build details. Quick results explicitly identify that database/provider/build checks were not run. Mock passes establish behaviour against those stand-ins, not real delivery, provider credentials, browser CORS, model quality or responsive usability.

The first dependency installation and any missing tool download need network access. Installed checks run locally; Next.js/browser dependencies may still have their own network behaviour. “No hosted CI minutes” does not mean no local CPU, electricity or installation downloads.

## Optional Git pre-push hook

The monorepo is now initialised as a Git repository on `main`, with the requested `gajendraxdev/urbankind` remote. The hook remains opt-in; repository access/publication and server deployment are tracked separately in [DEPLOYMENT.md](DEPLOYMENT.md).

Once this monorepo is the Git repository root, enable the provided hook:

```powershell
git config --local --get core.hooksPath
# If another hooks directory is configured, integrate the check there instead.
git config --local core.hooksPath .githooks
git update-index --chmod=+x .githooks/pre-push
```

The `update-index` command applies after the hook file has been added to Git. The file is executable on POSIX filesystems as well. Keep `.githooks/pre-push` in LF format using the provided `.gitattributes`. Git for Windows supplies the shell required by the hook.

Every ordinary push then runs the full local check. A failure stops that push; there is no deployment or remote build. Hooks do not propagate automatically just because the hook files are committed. To disable this setup later, run `git config --local --unset core.hooksPath`, provided this project still uses `.githooks` and no different hook configuration has replaced it.

Do not replace an existing custom hook configuration without incorporating its work. If the monorepo is committed below a larger repository root, the hook path/command must be adapted to that layout. Team-enforced protected-branch checks would require a separate CI decision later.

## Before the next feature

Run the full check once on your machine, then use quick checks while editing and the full check before pushing. The proposed community/profile/government work is documented in [COMMUNITY_AND_PROFILES_PLAN.md](COMMUNITY_AND_PROFILES_PLAN.md) and has not been implemented.
