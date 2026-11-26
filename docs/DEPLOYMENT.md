# GitHub Actions deployment to a Linux server

The monorepo is initialised on `main` with remote `https://github.com/gajendraxdev/urbankind.git`. The private repository was created for the requested owner through the signed-in GitHub CLI. A live deployment still requires SSH secrets and server preparation; publishing this manual-only workflow does not start a deployment.

## How it runs

The first setup uses **Actions → Deploy UrbanKind → Run workflow**, on `main` only. There is no automatic push or PR trigger yet. The hosted runner checks out the selected commit, archives tracked source and sends it over SSH. Dependencies, the production build and quick checks run on your server; the Actions job stays connected and therefore still uses runner minutes while it waits. It avoids a separate hosted build/test job but does not eliminate Actions usage.

The server installs from the frozen pnpm lockfile, builds a fresh release, runs formatting/type checks, applies migrations to the configured application database, updates `current`, starts/reloads three PM2 processes, checks API/web responses and process status, then saves PM2 state. Full synthetic database/provider tests remain local via `pnpm check`; they are never run against the production database.

Only the source archive is sent: no `.git`, local `.env`, uploads or installed dependencies. The server does not need a GitHub PAT or GitHub repository SSH key. Builds require network access to install dependencies. Keep a database backup before deploying migration changes. Application rollback cannot undo a database migration; schema changes must remain compatible with the previous release if rollback is expected.

## GitHub Actions secrets

Open the repository's **Settings → Secrets and variables → Actions → New repository secret**. Alternatively, use secrets on the `production` environment selected by the workflow.

| Secret               | Value                                                                                                                |
| -------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `DEPLOY_HOST`        | Server public IPv4 address or DNS hostname, without `https://`                                                       |
| `DEPLOY_USER`        | Linux account that owns the application and runs its PM2 processes                                                   |
| `DEPLOY_SSH_KEY`     | Complete private key dedicated to this deployment; its public key belongs in that account's `~/.ssh/authorized_keys` |
| `DEPLOY_KNOWN_HOSTS` | Verified SSH host-key entry/entries in `known_hosts` format for that host and port                                   |
| `DEPLOY_PATH`        | Canonical absolute application directory, normally `/var/www/urbankind`, without a trailing slash                    |
| `DEPLOY_PORT`        | Optional SSH port; defaults to `22`                                                                                  |

The workflow supports hostnames/IPv4 and conventional Linux usernames. Deployment paths must be below `/var/www`, `/srv` or `/home`, without spaces, relative segments or symlink segments. No server address, private key or credentials are stored in source.

Generate a dedicated, noninteractive deployment key locally and install only its public half on the server:

```bash
ssh-keygen -t ed25519 -C "urbankind-github-actions" -f ~/.ssh/urbankind_actions
```

For an unattended key, leave its passphrase empty. Keep the private key only in your own secure storage and the `DEPLOY_SSH_KEY` secret. Restrict that key to the deployment account; it does not need root or sudo during normal deployment.

Obtain the server host-key fingerprint through its trusted console (for example `ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub`). Collect the entry with `ssh-keyscan -p PORT -H HOST`, compare its fingerprint against the console, and put the verified entry in `DEPLOY_KNOWN_HOSTS`. A custom-port entry must match `[HOST]:PORT`. The workflow enforces host-key verification and does not trust an unchecked runtime scan.

## Server prerequisites

The script targets a conventional Linux server with Bash and GNU tools; Ubuntu 24.04 is a suitable baseline. Install Node 24+, pnpm **10.32.1**, PM2, PostgreSQL/connectivity, curl, tar, coreutils and util-linux (`flock`). Install Node/PM2/pnpm for the same deployment account, accessible to noninteractive SSH sessions. An existing compatible runtime (including Node 26) is retained. If noninteractive SSH has no compatible Node on PATH, the script loads the user's configured nvm default. It never installs tools or forces Node 24 specifically.

Your Nginx/domain/certificate setup stays under your control. Prepare this layout, replacing `deploy` with your actual account:

```bash
sudo install -d -o deploy -g deploy -m 0750 /var/www/urbankind
# Run the following as the deployment account:
mkdir -p /var/www/urbankind/shared/uploads
chmod 700 /var/www/urbankind/shared
touch /var/www/urbankind/shared/.env
chmod 600 /var/www/urbankind/shared/.env
```

This creates only the shared data directory. Do not manually create `current` as a real directory; deployment creates it as a symlink. Do not manually start duplicate PM2 instances on ports 3000/4000. Existing apps with the three UrbanKind PM2 names must belong to this deployment layout.

```text
/var/www/urbankind/
  shared/.env           # application secrets, remains on the server
  shared/uploads/       # persistent local images/staging fallback
  incoming/             # source archive pending deployment
  releases/<release>/   # source, node_modules, .next-build, .env symlink
  current -> releases/<release>
```

Successful source archives are removed. Failed releases and previous releases are retained for inspection/rollback; review and remove obsolete releases separately when they are no longer needed.

## Production application environment

Use the fields in `.env.example` as a template for `shared/.env`. Fill the production values directly on the server, not as browser variables or in the Git repository:

```dotenv
DATABASE_URL=postgres://APP_USER:URL_ENCODED_PASSWORD@127.0.0.1:5432/urbankind
WEB_ORIGIN=https://YOUR_DOMAIN
API_URL=http://127.0.0.1:4000
API_HOST=127.0.0.1
PORT=4000
NODE_ENV=production
DEV_AUTH=false
ADMIN_EMAILS=YOUR_ADMIN_LOGIN_EMAIL
STORAGE_PROVIDER=r2
# Use STORAGE_PROVIDER=local until R2 credentials/bucket are ready.
UPLOAD_ROOT=/var/www/urbankind/shared/uploads
GOOGLE_REDIRECT_URI=https://YOUR_DOMAIN/backend/auth/google/callback
```

Add the actual Google OAuth, SMTP/Nodemailer, OpenAI and R2 values from the integration guide. At least one working production sign-in method is needed for users to log in; local development codes are disabled. Update Google OAuth authorised origin/callback and the R2 CORS frontend origin to the final HTTPS domain. The separately configured Google Maps browser key is intentionally public and must have appropriate referrer/API restrictions. Other credentials must not use a `NEXT_PUBLIC_` prefix.

PM2 reads the shared environment again on deployment; the three process definitions force production mode, disable development auth, bind API/web to loopback and give local images a persistent path. The web app runs on 3000, API on 4000 and the worker has no public port. The production build writes `.next-build`, matching the PM2 startup configuration.

The deployment database user must have the privileges needed by the checked-in Drizzle migrations. The script never runs seed data. For an existing manually managed database without Drizzle's migration history, establish its migration baseline before the first automated deployment rather than replaying an initial schema onto existing tables.

## PM2 and Nginx

The checked-in `deploy/ecosystem.config.cjs` manages:

| PM2 name           | Purpose                                  | Listen address   |
| ------------------ | ---------------------------------------- | ---------------- |
| `urbankind-web`    | Next.js production server                | `127.0.0.1:3000` |
| `urbankind-api`    | Fastify API                              | `127.0.0.1:4000` |
| `urbankind-worker` | Image queue and temporary-upload cleanup | None             |

Configure Nginx to proxy the domain to **127.0.0.1:3000**. Next.js routes `/backend/*`, `/media/*` and `/uploads/*` to the internal API. Forward Host, X-Real-IP, X-Forwarded-For and X-Forwarded-Proto; allow request bodies up to 6 MB. A minimal optional example is in `deploy/nginx.conf.example`; integrate it with your TLS/certificate setup. The SSH host/port must be reachable from the Actions runner. Keep ports 3000, 4000 and PostgreSQL off the public network. Fastify trusts forwarded client addresses only from loopback proxies, with a regression test covering untrusted/forged chains.

Configure PM2's system startup service once for the deployment account using `pm2 startup` and the exact system command it prints. After successful deployment `pm2 save` persists the process list. Use the same account for Actions SSH, PM2 commands and the startup service. Protect the account's `.pm2` directory: PM2 persists application environment values there.

## First deployment and verification

1. Make the GitHub repository available and push the local `main` branch. No workflow runs on push in this initial configuration.
2. Finish server dependencies, database, shared environment, deploy-account SSH access and Nginx/TLS.
3. Add the five required deployment secrets (plus the optional port) to GitHub.
4. Open **Actions → Deploy UrbanKind → Run workflow → main**.
5. Check the workflow result, open the HTTPS domain, sign in and verify admin access using an allowlisted email. Check a real upload, email and provider flow separately; local mocks do not establish live provider readiness.

The deployment checks `/health`, `/cities` (which accesses the database), the web home page and all three PM2 process statuses. These checks do not exercise Google consent, email delivery, R2 CORS or OpenAI output quality. Nginx/certificate/public-domain verification remains a separate server acceptance step.

If the build/type/migration stage fails, the running release is not switched. After switching, a failure attempts to restore the previous symlink and PM2 process configuration; on a first-deployment failure the new processes are stopped and the current symlink is removed. Database changes remain applied. Inspect PM2 logs and the Actions output before retrying. Never run the full `pnpm check` against the production database.

The script retains all release directories and serialises deployments with both Actions concurrency and a server lock. It does not claim zero downtime: these PM2 processes use fork mode and restart during activation.

## References

- [GitHub workflow dispatch](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax#onworkflow_dispatch)
- [PM2 application configuration](https://pm2.keymetrics.io/docs/usage/application-declaration/)
- [Provider setup](INTEGRATIONS.md)
- [Local validation](LOCAL_CHECKS.md)
