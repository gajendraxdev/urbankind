#!/usr/bin/env bash
# Invoked over SSH by deploy.yml. Never run tests against the production DB.
set -Eeuo pipefail
umask 077

fail() { printf 'Deployment stopped: %s\n' "$1" >&2; exit 1; }
[[ $# == 3 ]] || fail 'Expected deployment directory, release ID and archive checksum.'
base="$1"
release_id="$2"
checksum="$3"
[[ "$base" =~ ^/(var/www|srv|home)/[a-zA-Z0-9_./-]+$ ]] || fail 'Use an application directory under /var/www, /srv or /home.'
[[ "$base/" != *'/../'* && "$base/" != *'/./'* ]] || fail 'Relative path segments are not allowed.'
[[ "$release_id" =~ ^[0-9a-f]{40}-[0-9]+-[0-9]+$ ]] || fail 'Invalid release ID.'
[[ "$checksum" =~ ^[0-9a-f]{64}$ ]] || fail 'Invalid archive checksum.'

# Keep an existing compatible runtime. When SSH has not loaded one, load the
# user's configured nvm default; never install tools or force a major version.
if ! { command -v node >/dev/null && node -e 'if (Number(process.versions.node.split(".")[0]) < 24) process.exit(1)'; } \
  && [[ -s "$HOME/.nvm/nvm.sh" ]]; then
  set +u
  source "$HOME/.nvm/nvm.sh"
  set -u
fi
for tool in node pnpm pm2 curl tar sha256sum flock realpath; do
  command -v "$tool" >/dev/null || fail "Install $tool for the deployment user first."
done
node -e 'if (Number(process.versions.node.split(".")[0]) < 24) process.exit(1)' || fail 'Node 24 or newer is required.'
[[ "$(pnpm --version)" == '10.32.1' ]] || fail 'Install pnpm 10.32.1 for the deployment user.'
[[ "$base" == "$(realpath -m -- "$base")" ]] || fail 'Use a canonical deployment directory without symlink segments or a trailing slash.'
[[ -d "$base" && -w "$base" ]] || fail 'Create the deployment directory and give the deployment user ownership.'

exec 9> "$base/.deploy.lock"
flock -n 9 || fail 'Another deployment is already running on this server.'
shared="$base/shared"
release="$base/releases/$release_id"
archive="$base/incoming/$release_id.tar.gz"
env_file="$shared/.env"
[[ -f "$env_file" && -r "$env_file" ]] || fail 'Create shared/.env on the server before deploying.'
[[ -f "$archive" ]] || fail 'The source archive was not uploaded.'
printf '%s  %s\n' "$checksum" "$archive" | sha256sum --check --status || fail 'Source archive checksum did not match.'
[[ ! -e "$base/current" || -L "$base/current" ]] || fail 'current must be a release symlink, not a directory.'

node --env-file="$env_file" -e '
  const e = process.env;
  if (!e.DATABASE_URL || !/^postgres(ql)?:\/\//.test(e.DATABASE_URL)) throw new Error("Set DATABASE_URL in shared/.env");
  const origin = new URL(e.WEB_ORIGIN || "");
  if (origin.protocol !== "https:" || origin.pathname !== "/" || origin.search || origin.hash || origin.username || origin.password) throw new Error("Set WEB_ORIGIN to the HTTPS origin without a path");
  if (e.DEV_AUTH === "true") throw new Error("Set DEV_AUTH=false for production");
  if (e.UPLOAD_ROOT && !require("node:path").isAbsolute(e.UPLOAD_ROOT)) throw new Error("UPLOAD_ROOT must be absolute in production");
'

previous=""
if [[ -L "$base/current" ]]; then
  previous="$(realpath -e -- "$base/current")"
  [[ "$previous" == "$base/releases/"* && -f "$previous/deploy/ecosystem.config.cjs" ]] || fail 'The existing release target is outside this deployment layout.'
fi
switched=0
rollback() {
  local status=$?
  trap - EXIT HUP INT TERM
  set +e
  if (( switched )); then
    if [[ -n "$previous" ]]; then
      ln -s -- "$previous" "$base/current.rollback-$release_id"
      mv -Tf -- "$base/current.rollback-$release_id" "$base/current"
      pm2 startOrReload "$base/current/deploy/ecosystem.config.cjs" --update-env
      pm2 save
      printf 'Attempted to restore the previous application release. Database migrations were not reversed.\n' >&2
    else
      pm2 stop urbankind-web urbankind-api urbankind-worker
      [[ -L "$base/current" ]] && rm -- "$base/current"
      printf 'First release failed its checks; UrbanKind processes were stopped.\n' >&2
    fi
  fi
  printf 'Deployment failed; inspect the server PM2 logs.\n' >&2
  exit "${status:-1}"
}
trap rollback EXIT
trap 'exit 130' INT
trap 'exit 143' HUP TERM

mkdir -p -- "$base/releases" "$shared/uploads"
mkdir -- "$release"
tar --extract --gzip --file "$archive" --directory "$release" --no-same-owner --no-same-permissions
ln -s -- "$env_file" "$release/.env"
ln -s -- "$shared/uploads" "$release/apps/api/uploads"
chmod 600 "$env_file"
cd "$release"

# Build before changing the running release. Dev tools are needed for build,
# TypeScript and drizzle-kit; they intentionally remain installed on the server.
export NEXT_TELEMETRY_DISABLED=1
export NEXT_BUILD_DIR=.next-build
export API_URL=http://127.0.0.1:4000
pnpm install --frozen-lockfile --prod=false
pnpm --filter @urbankind/web build
pnpm check:quick

# The production DB is used only by migrations and the application, never tests.
pnpm --filter @urbankind/db db:migrate
ln -s -- "$release" "$base/current.next-$release_id"
mv -Tf -- "$base/current.next-$release_id" "$base/current"
switched=1
pm2 startOrReload "$base/current/deploy/ecosystem.config.cjs" --update-env

healthy=0
for attempt in $(seq 1 30); do
  if curl --fail --silent --max-time 5 --output /dev/null http://127.0.0.1:4000/health \
    && curl --fail --silent --max-time 5 --output /dev/null http://127.0.0.1:4000/cities \
    && curl --fail --silent --max-time 5 --output /dev/null http://127.0.0.1:3000/; then
    healthy=1
    break
  fi
  sleep 2
done
(( healthy )) || fail 'The API or web application did not become healthy.'
pm2 jlist | node -e '
  let input = "";
  process.stdin.on("data", chunk => input += chunk);
  process.stdin.on("end", () => {
    const apps = JSON.parse(input);
    const wanted = ["urbankind-api", "urbankind-web", "urbankind-worker"];
    if (!wanted.every(name => apps.some(app => app.name === name && app.pm2_env.status === "online"))) process.exit(1);
  });
'
pm2 save
trap - EXIT HUP INT TERM
rm -f -- "$archive"
printf 'Deployed %s. API and web checks passed; all three PM2 processes are online.\n' "$release_id"
