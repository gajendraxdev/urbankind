# CI and artifact-only VM deployment

The pipeline builds once in GitHub Actions and deploys the exact tested runtime artifact. The production VM does not install dependencies, compile TypeScript, build Next.js, run tests, clone source or install tools.

## Workflow separation

| Workflow                       | Trigger                                    | Work                                                                                                                  | Production access                                |
| ------------------------------ | ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| `.github/workflows/ci.yml`     | Push to main, pull requests, manual CI run | Formatting, types, isolated database/provider tests, web/API builds, runtime packaging and sealed-artifact smoke test | None; no SSH/production secrets                  |
| `.github/workflows/deploy.yml` | Manual only, on main, with `ci_run_id`     | Verify successful trusted CI provenance, download its immutable artifact, verify checksum, transfer and activate      | Deployment SSH secrets, `production` environment |

A CI success, push, pull request or workflow completion cannot trigger deployment. Pushing this correction may run CI; no deployment is being triggered as part of the correction. Never rerun the old source-building deployment attempts: their historical workflow/script revisions remain unchanged. A future deployment must use the current **Run workflow** form and a successful new CI run ID.

CI uses the committed pnpm lockfile and pinned action revisions. Postgres 16 is an ephemeral CI service. The existing local Postman OpenAI/R2 simulation exercises success and failure cases without production provider credentials. Full tests use only the CI database and synthetic identities. Failed checks or smoke tests prevent publication of the deployable artifact; diagnostic artifacts are separate.

## Built runtime contents

```text
release.json                          # tested commit, format and native/runtime requirements
api/dist/                             # compiled API, worker and migration JavaScript
api/node_modules/                     # self-contained production dependencies
api/migrations/                       # checked-in SQL and migration journal
web/apps/web/server.js                # minimal Next.js standalone server
web/apps/web/.next-build/              # compiled pages, server bundles and static assets
web/apps/web/public/                   # public assets
web/node_modules/...                  # only the web server's traced dependencies
deploy/                               # PM2 configuration and small release verifier
```

`pnpm deploy --prod --legacy` runs only on the CI runner to construct the portable API dependency tree. API/library `files` allowlists include compiled `dist` output. Workspace exports are rewritten to JavaScript only in the packaged copy; local development retains its existing source imports. The web package uses Next.js standalone output with a monorepo tracing root and explicitly copied static/public assets.

The package step rejects secret files, source/test directories, dependency links outside the artifact, missing runtime files and direct development-tool dependencies. It produces `release.tar.gz`, `release.tar.gz.sha256` and `release.json`. No production `.env`, uploads, Git checkout, pnpm, TypeScript compiler, drizzle-kit CLI or test suite is required on the VM.

CI extracts the archive outside the checkout, where workspace dependencies cannot fill gaps. It applies compiled migrations twice to its dedicated local `uk_artifact_ci` database to check migration-ledger idempotency, boots the compiled API/worker and standalone web server, and requests the home page, API proxy, database-backed cities route, logo and a compiled JavaScript asset. Only after this succeeds is `urbankind-runtime` uploaded. This establishes artifact startup against CI fixtures, not live provider readiness.

## Native platform compatibility

CI uses Node **26.13.1**, matching the supplied server runtime. The server must use the same Node major as the artifact. Repository variable `DEPLOY_ARCH` is `x64` by default; set it to `arm64` for an ARM64 VM before building CI artifacts. Confirm the VM with `uname -m` after recovery (`x86_64` means `x64`, `aarch64` means `arm64`).

The x64 build uses Ubuntu 22.04; ARM64 uses Ubuntu 24.04. The manifest records actual Linux architecture, Node major and glibc runtime. The VM rejects an incompatible CPU, Node major or older glibc before loading native dependencies, running migrations or changing PM2. This conservative check is intentional: an arbitrary Linux artifact is not automatically portable across native environments. If the server is older than the selected build baseline, adjust the build environment first; do not bypass verification.

## Server layout and prerequisites

The selected deployment path is `/home/ubuntu/deploy`. All server work runs as the same `ubuntu` account that owns the PM2 processes.

```text
/home/ubuntu/deploy/
  shared/.env              # server-only production settings
  shared/uploads/          # persistent images/local fallback
  incoming/                # uploaded runtime archive
  releases/<release>/      # extracted runnable artifact
  current -> releases/<release>
```

The VM needs an existing compatible Node installation, PM2, PostgreSQL access, Bash and standard GNU tools (`curl`, `tar`, `sha256sum`, `flock`, `realpath`, `timeout`). It does not need pnpm. No installer, upgrade, swap-file change or server-provisioning step is included. Noninteractive SSH uses the existing compatible Node on PATH, or loads the account's configured nvm default when necessary.

The small VM still needs sufficient space/memory for extraction and the three application processes. The pipeline does not claim that every VM size can run this application. Recover the previously unresponsive server and inspect remaining processes, memory and disk before any future deployment.

Do not create `current` as a real directory. The deployment user must own the canonical base directory. The existing shared environment and uploads are retained across releases; they are never overwritten by the CI artifact.

## GitHub secrets and variables

Add these under repository **Settings → Secrets and variables → Actions**, or use secrets on the workflow's `production` environment:

| Secret               | Value                                                     |
| -------------------- | --------------------------------------------------------- |
| `DEPLOY_HOST`        | Server IPv4 address or DNS hostname, without a URL scheme |
| `DEPLOY_USER`        | `ubuntu` for this server                                  |
| `DEPLOY_SSH_KEY`     | Existing dedicated deployment private key                 |
| `DEPLOY_KNOWN_HOSTS` | Verified SSH host-key entry for that exact host/port      |
| `DEPLOY_PATH`        | `/home/ubuntu/deploy`                                     |
| `DEPLOY_PORT`        | Optional; defaults to `22`                                |

`DEPLOY_ARCH` is a non-secret repository variable, not an application secret. CI needs no production keys. The workflow token has only contents/read for CI and contents/read plus actions/read for deployment provenance/artifact download. Configure production-environment reviewers in GitHub if your team wants an additional human release gate.

Strict SSH host verification remains enabled. Existing deployment keys are reused; no credentials are regenerated. A custom SSH port requires the corresponding `[HOST]:PORT` known-hosts entry. The server does not need a GitHub PAT or Git repository key because only the ready-to-run archive is transferred.

## Application environment

Keep the complete application settings on the server at `/home/ubuntu/deploy/shared/.env`, readable only by the deployment user. Relevant production settings include:

```dotenv
NODE_ENV=production
DEV_AUTH=false
DATABASE_URL=postgres://APP_USER:URL_ENCODED_PASSWORD@127.0.0.1:5432/urbankind
WEB_ORIGIN=https://YOUR_DOMAIN
API_URL=http://127.0.0.1:4000
ADMIN_EMAILS=YOUR_ADMIN_LOGIN_EMAIL
UPLOAD_ROOT=/home/ubuntu/deploy/shared/uploads
GOOGLE_REDIRECT_URI=https://YOUR_DOMAIN/backend/auth/google/callback
```

Include the configured Google OAuth, SMTP, OpenAI and R2 values from `.env.example`/the integration guide. PM2 reads the shared file on activation; private values are not provided to CI or baked into the browser bundle. The browser uses relative `/backend` URLs and retrieves its intentionally public, restricted Maps key from the API at runtime. No production domain is required to compile this frontend. If `NEXT_PUBLIC_*` configuration is introduced later, supply only non-secret public values explicitly at CI build time and update the build contract.

The release verifier reports all missing/invalid core settings together without printing their values. The runtime migration command reads `DATABASE_URL` from the explicit shared file. Application credentials are never saved as an artifact or echoed into deployment logs.

## Manual release procedure — do not run during server recovery

1. Push the change or run **CI** manually on main. This does not access the VM.
2. Wait for CI to finish successfully, including its sealed-artifact smoke test.
3. Copy the numeric CI run ID from its URL. Confirm its artifact architecture/runtime matches the recovered server.
4. When deployment is authorised, open **Deploy UrbanKind → Run workflow**, choose main, and enter that ID as `ci_run_id`.
5. The workflow accepts only a successful `.github/workflows/ci.yml` run from this repository's main branch, triggered by push or manual CI dispatch. PR/fork/failed/in-progress runs are rejected.
6. It downloads the artifact from that exact run, checks SHA-256 and commit metadata, then transfers it over SSH.

The VM verifies checksum, archive paths, release layout, tested commit, runtime compatibility and production settings; applies compiled migrations; switches the release symlink; activates PM2; checks `/health`, database-backed `/cities`, the web page and all three PM2 statuses; then saves PM2 state. There are no package-registry calls or build/test operations on the VM.

Remote activation has a 300-second timeout independently of the Actions client. Individual migrations, PM2 commands and HTTP checks are also bounded. Server flock and Actions concurrency prevent simultaneous activation. The deployment closes its lock descriptor for PM2 commands so long-lived PM2 processes do not inherit the deployment lock.

Failure before activation leaves the running app unchanged. A failure after switching attempts to restore the previous app release and PM2 configuration; a failed first release stops its three processes. This is application rollback only: database changes are not reversed. Keep migration changes compatible with the previous application and maintain backups. Fork-mode PM2 restarts can have brief downtime; zero downtime is not claimed.

## Nginx, PM2 and live acceptance

Nginx continues to proxy the HTTPS domain to `127.0.0.1:3000`. The standalone Next.js server forwards `/backend/*`, `/media/*` and `/uploads/*` to `127.0.0.1:4000`. Both bind to loopback; the worker has no public port. PM2 names remain `urbankind-web`, `urbankind-api` and `urbankind-worker`. No Nginx/certificate/system startup changes are performed by this pipeline.

The ready-to-copy [Nginx configuration](../deploy/nginx.conf.example) uses `urbankind.thesudoer.com`, redirects HTTP to HTTPS while preserving the path/query, and references the existing Let's Encrypt `fullchain.pem` and `privkey.pem`. Install its contents as `/etc/nginx/sites-available/urbankind`, enable that site once, then run `sudo nginx -t && sudo systemctl reload nginx`. Replace any existing server blocks for this same domain rather than enabling duplicate definitions. The application shared environment must use `WEB_ORIGIN=https://urbankind.thesudoer.com` and `GOOGLE_REDIRECT_URI=https://urbankind.thesudoer.com/backend/auth/google/callback`; register that exact callback with Google too. This configuration assumes Nginx receives traffic directly from clients; another reverse proxy/CDN requires its trusted client-IP configuration.

After a future authorised deployment, check the public domain, login/admin access, real email delivery, Google OAuth and Maps restrictions, R2 upload/download/CORS and OpenAI behaviour. CI fixtures do not establish those live integrations.

References: [Next.js standalone deployment](https://nextjs.org/docs/15/app/api-reference/config/next-config-js/output), [PM2 application configuration](https://pm2.keymetrics.io/docs/usage/application-declaration/), [provider setup](INTEGRATIONS.md), [local checks](LOCAL_CHECKS.md).

## Release retention

After successful health checks and `pm2 save`, activation keeps three recognised release directories, always protecting the active and immediately previous release. Other recognised releases are removed only after canonical-path/current-target checks. Unrelated folders and symlinks are ignored. Leftover recognised incoming archives/listings older than seven days are removed. Cleanup errors are logged for attention and do not roll back a healthy application. This helper performs no dependency installation or build.

The review-fix release also contains schema migrations `0006_review_revisions.sql`, `0007_media_retention.sql` and `0008_evidence_retention.sql`, in addition to the previously prepared profile migration. They preserve old verification notes, default existing revision counters, and retain referenced civic images. They have been exercised in disposable schemas only; no production migration or deployment was triggered while fixing the review.

The second review adds `0009_profile_revision_cleanup_retry.sql`: existing personal profiles receive revision 1, and existing media receive an initial cleanup eligibility timestamp. This migration adds columns only and preserves public profile IDs, account keys, civic references and evidence. Apply it before starting the updated API/worker through the existing compiled-migration deployment step. It has been tested in disposable fresh and upgrade schemas; it has not been applied to the production database during development. Account normalisation into a separate users table is deferred to a separate change.

Activation uses stable `current` paths and checks PM2's stored executable and working directory. UrbanKind processes still bound to an older release are recreated individually by process ID; other PM2 applications are untouched. Rollback uses the same reconciliation helper. Health checks compare the API's startup manifest commit and the web server's `/_urbankind/release.json` against the tested commit, preventing a healthy older runtime from being reported as a successful update. The public release endpoint contains only a commit identifier.
