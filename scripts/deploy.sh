#!/usr/bin/env bash
# Activation only. The tested runtime and dependencies are already built.
set -Eeuo pipefail
umask 077
fail() { printf 'Deployment stopped: %s\n' "$1" >&2; exit 1; }
[[ $# == 3 ]] || fail 'Expected deployment directory, release ID and checksum.'
base="$1"; release_id="$2"; checksum="$3"
[[ "$base" =~ ^/(var/www|srv|home)/[a-zA-Z0-9_./-]+$ ]] || fail 'Invalid deployment directory.'
[[ "$base/" != *'/../'* && "$base/" != *'/./'* ]] || fail 'Relative path segments are not allowed.'
[[ "$release_id" =~ ^[0-9a-f]{40}-[0-9]+-[0-9]+$ ]] || fail 'Invalid release ID.'
[[ "$checksum" =~ ^[0-9a-f]{64}$ ]] || fail 'Invalid checksum.'

if ! { command -v node >/dev/null && node -e 'if (Number(process.versions.node.split(".")[0]) < 24) process.exit(1)'; } \
  && [[ -s "$HOME/.nvm/nvm.sh" ]]; then
  set +u
  source "$HOME/.nvm/nvm.sh"
  set -u
fi
for tool in node pm2 curl tar sha256sum flock realpath timeout; do
  command -v "$tool" >/dev/null || fail "$tool must already be available for the deployment user."
done
[[ "$base" == "$(realpath -m -- "$base")" && -d "$base" && -w "$base" ]] || fail 'Use a writable canonical deployment directory.'
exec 9> "$base/.deploy.lock"
flock -n 9 || fail 'Another deployment is running.'
shared="$base/shared"; env_file="$shared/.env"
release="$base/releases/$release_id"
archive="$base/incoming/$release_id.tar.gz"
[[ -r "$env_file" && -f "$archive" ]] || fail 'Shared environment or runtime artifact is missing.'
printf '%s  %s\n' "$checksum" "$archive" | sha256sum --check --status || fail 'Artifact checksum mismatch.'
[[ ! -e "$base/current" || -L "$base/current" ]] || fail 'current must be a release symlink.'

listing="$base/incoming/$release_id.files"
tar -tzf "$archive" > "$listing"
while IFS= read -r member; do
  [[ "$member" != /* && "/$member/" != *'/../'* ]] || fail 'Unsafe artifact path.'
done < "$listing"
rm -f -- "$listing"
mkdir -p -- "$base/releases" "$shared/uploads"
mkdir -- "$release"
tar -xzf "$archive" -C "$release" --no-same-owner --no-same-permissions
timeout --signal=TERM --kill-after=5s 20s node "$release/deploy/release.cjs" \
  "$release" "$env_file" "${release_id:0:40}"
chmod 600 "$env_file"
export URBANKIND_ENV_FILE="$env_file"

previous=""
if [[ -L "$base/current" ]]; then
  previous="$(realpath -e -- "$base/current")"
  [[ "$previous" == "$base/releases/"* && -f "$previous/deploy/ecosystem.config.cjs" ]] || fail 'Invalid previous release target.'
fi
switched=0
finish() {
  local status=$?
  trap - EXIT HUP INT TERM
  set +e
  if (( status != 0 && switched )); then
    if [[ -n "$previous" ]]; then
      ln -s -- "$previous" "$base/current.rollback-$release_id"
      mv -Tf -- "$base/current.rollback-$release_id" "$base/current"
      timeout --kill-after=5s 60s node "$release/deploy/activate.cjs" "$base/current/deploy/ecosystem.config.cjs" 9>&-
      timeout --kill-after=5s 15s pm2 save 9>&-
      printf 'Attempted application rollback. Database migrations remain applied.\n' >&2
    else
      timeout --kill-after=5s 15s pm2 stop urbankind-web urbankind-api urbankind-worker 9>&-
      [[ -L "$base/current" ]] && rm -- "$base/current"
      printf 'First release failed activation; UrbanKind processes were stopped.\n' >&2
    fi
  fi
  exit "$status"
}
trap finish EXIT
trap 'exit 130' INT
trap 'exit 143' HUP TERM

printf '[deploy] Applying compiled database migrations.\n'
timeout --signal=TERM --kill-after=5s 90s node "$release/api/dist/migrate.js" "$env_file"
ln -s -- "$release" "$base/current.next-$release_id"
mv -Tf -- "$base/current.next-$release_id" "$base/current"
switched=1
printf '[deploy] Activating the tested runtime with PM2.\n'
timeout --kill-after=5s 90s node "$release/deploy/activate.cjs" "$base/current/deploy/ecosystem.config.cjs" 9>&-

healthy=0
for attempt in $(seq 1 20); do
  if curl --fail --silent --max-time 2 --output /dev/null http://127.0.0.1:4000/health \
    && curl --fail --silent --max-time 2 --output /dev/null http://127.0.0.1:4000/ready \
    && curl --fail --silent --max-time 2 --output /dev/null http://127.0.0.1:4000/cities \
    && curl --fail --silent --max-time 2 --output /dev/null http://127.0.0.1:3000/; then
    healthy=1; break
  fi
  sleep 1
done
(( healthy )) || fail 'Runtime health checks failed.'
curl --fail --silent --max-time 5 http://127.0.0.1:3000/_urbankind/release.json | node -e '
  let text=""; process.stdin.on("data", chunk => text += chunk);
  process.stdin.on("end", () => { if (JSON.parse(text).commit !== process.argv[1]) process.exit(1); });
' "${release_id:0:40}" || fail 'The web server is not serving the tested commit.'
curl --fail --silent --max-time 5 http://127.0.0.1:4000/health | node -e '
  let text=""; process.stdin.on("data", chunk => text += chunk);
  process.stdin.on("end", () => { if (JSON.parse(text).data?.commit !== process.argv[1]) process.exit(1); });
' "${release_id:0:40}" || fail 'The API is not serving the tested commit.'
timeout --kill-after=5s 15s pm2 jlist 9>&- | node -e '
  let data = "";
  process.stdin.on("data", chunk => data += chunk);
  process.stdin.on("end", () => {
    const apps = JSON.parse(data);
    if (!["urbankind-api", "urbankind-web", "urbankind-worker"].every(name => apps.some(app => app.name === name && app.pm2_env.status === "online"))) process.exit(1);
  });
'
timeout --kill-after=5s 15s pm2 save 9>&-
rm -f -- "$archive"
if ! timeout --kill-after=5s 20s node "$release/deploy/prune-releases.cjs" "$base" "$release_id" "${previous##*/}"; then
  printf '[deploy] Release is healthy; retention cleanup requires attention.\n' >&2
fi
printf '[deploy] Release %s is healthy.\n' "$release_id"
