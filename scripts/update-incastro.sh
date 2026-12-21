#!/usr/bin/env bash
set -Eeuo pipefail
umask 077
PROJECT_ROOT=/project/incastro
APP="$PROJECT_ROOT/incastro-mvp"
SHARED="$PROJECT_ROOT/shared"
LOCK="$PROJECT_ROOT/.update.lock"
RELEASE_ZIP="${1:-}"
[[ "$RELEASE_ZIP" = /* && -f "$RELEASE_ZIP" ]] || { echo 'Pass an existing absolute ZIP path.' >&2; exit 2; }
[[ "$(id -u)" -ne 0 ]] || { echo 'Run as the Ubuntu user that owns the PM2 process, not root.' >&2; exit 2; }
command -v node >/dev/null && command -v npm >/dev/null && command -v pm2 >/dev/null && command -v python3 >/dev/null || { echo 'Install Node.js 22.13+, npm, PM2 and Python 3 first.' >&2; exit 2; }
node -e 'const [a,b]=process.versions.node.split(".").map(Number);if(a<22||(a===22&&b<13))process.exit(1)' || { echo 'Node.js 22.13+ is required.' >&2; exit 2; }
mkdir -p "$PROJECT_ROOT" "$SHARED" "$PROJECT_ROOT/backups"
exec 9>"$LOCK"
flock -n 9 || { echo 'Another Incastro update is in progress.' >&2; exit 2; }
STAGE="$(mktemp -d "$PROJECT_ROOT/.release-XXXXXXXX")"
BACKUP="$PROJECT_ROOT/backups/incastro-$(date -u +%Y%m%dT%H%M%S)-$$"
SWAPPED=0
HAD_APP=0
HAD_PROCESS=0
pm2 describe incastro >/dev/null 2>&1 && HAD_PROCESS=1
rollback() {
 local failure="$?"
 trap - ERR
 echo "Update failed; restoring the previous release (exit $failure)." >&2
 if [[ "$SWAPPED" = 1 ]]; then
  [[ -d "$APP" ]] && mv "$APP" "$PROJECT_ROOT/failed-$(date -u +%Y%m%dT%H%M%S)-$$"
  if [[ "$HAD_APP" = 1 && -d "$BACKUP" ]]; then
   mv "$BACKUP" "$APP"
   pm2 startOrReload "$APP/ecosystem.config.cjs" --only incastro --update-env || true
   pm2 save || true
  elif [[ "$HAD_PROCESS" = 0 ]]; then
   pm2 delete incastro >/dev/null 2>&1 || true
  fi
 fi
 [[ -d "$STAGE" ]] && rm -rf -- "$STAGE"
 echo 'Shared .env, local workspace state, databases and uploads were not rolled back or deleted.' >&2
 exit "$failure"
}
trap rollback ERR
python3 - "$RELEASE_ZIP" "$STAGE" <<'PY'
import sys,zipfile,pathlib,json,stat
archive,dest=sys.argv[1:]
with zipfile.ZipFile(archive) as z:
 infos=z.infolist()
 if len(infos)>20000 or sum(i.file_size for i in infos)>250_000_000:raise SystemExit('Archive exceeds release limits')
 for i in infos:
  p=pathlib.PurePosixPath(i.filename)
  if p.is_absolute() or '..' in p.parts or '\\' in i.filename or stat.S_ISLNK(i.external_attr>>16):raise SystemExit('Unsafe archive entry')
  if p.name in ('.env','state.db') or 'node_modules' in p.parts or '.git' in p.parts:raise SystemExit('Archive contains runtime data, secrets or dependencies')
 packages=[]
 for i in infos:
  if pathlib.PurePosixPath(i.filename).name=='package.json' and len(pathlib.PurePosixPath(i.filename).parts)<=4:
   try:
    pkg=json.loads(z.read(i))
    if pkg.get('name')=='incastro':packages.append((i,pkg))
   except (ValueError,KeyError):pass
 if len(packages)!=1:raise SystemExit('Not a unique Incastro release')
 info,pkg=packages[0];prefix=str(pathlib.PurePosixPath(info.filename).parent)
 prefix='' if prefix=='.' else prefix+'/'
 for i in infos:
  if not i.filename.startswith(prefix):continue
  rel=i.filename[len(prefix):]
  if not rel:continue
  target=pathlib.Path(dest,rel)
  if i.is_dir():target.mkdir(parents=True,exist_ok=True)
  else:
   target.parent.mkdir(parents=True,exist_ok=True);target.write_bytes(z.read(i))
 marker=pathlib.Path(dest,'content/project.json')
 if not marker.exists() or json.loads(marker.read_text()).get('project')!='incastro':raise SystemExit('Missing Incastro project marker')
 print('Validated Incastro',pkg['version'])
PY
# Preserve operator configuration outside the replaceable app directory.
if [[ ! -f "$SHARED/.env" ]]; then
 if [[ -f "$APP/.env" ]]; then cp "$APP/.env" "$SHARED/.env"; else cp "$STAGE/.env.example" "$SHARED/.env"; fi
fi
chmod 600 "$SHARED/.env"
mkdir -p "$SHARED/data" "$SHARED/uploads"
ln -s "$SHARED/.env" "$STAGE/.env"
cd "$STAGE"
# ZIP extraction writes files without executable bits; restore tools before checks.
chmod +x bin/incastro.js test/fake/claude test/fake/codex test/fake/gemini test/fake/gh
npm ci --include=dev --no-audit --no-fund
npm run build
npm run check
# Validate the staged website on a free temporary port before touching the running app.
node scripts/preflight.mjs
EXPECTED_VERSION="$(node -p 'JSON.parse(require("fs").readFileSync("package.json","utf8")).version')"
if [[ -d "$APP" ]]; then
 HAD_APP=1
 # Copy legacy writable app folders into shared storage without replacing newer shared files.
 for local_dir in data uploads; do
  if [[ -d "$APP/$local_dir" && ! -L "$APP/$local_dir" ]]; then cp -an "$APP/$local_dir/." "$SHARED/$local_dir/"; fi
 done
 mv "$APP" "$BACKUP"
fi
SWAPPED=1
mv "$STAGE" "$APP"
ln -s "$SHARED/data" "$APP/data"
ln -s "$SHARED/uploads" "$APP/uploads"
chmod +x "$APP/bin/incastro.js" "$APP/test/fake/claude" "$APP/test/fake/codex" "$APP/test/fake/gemini" "$APP/test/fake/gh"
cd "$APP"
pm2 startOrReload ecosystem.config.cjs --only incastro --update-env
node scripts/health-check.mjs "$EXPECTED_VERSION"
pm2 save
trap - ERR
printf 'Incastro %s verified on 127.0.0.1:3159.\n' "$EXPECTED_VERSION"
[[ "$HAD_APP" = 1 ]] && printf 'Previous app backup: %s\n' "$BACKUP"
echo 'Shared configuration: /project/incastro/shared/.env'
