#!/usr/bin/env bash
# Packs the private video-core and style-storybook packages from sibling checkouts and installs them here without
# touching package-lock.json, then copies video-core's public/ assets (fonts, sfx).
# Override locations with VIDEO_CORE_DIR and STYLE_STORYBOOK_DIR.
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
core="${VIDEO_CORE_DIR:-$root/../video-core}"
style="${STYLE_STORYBOOK_DIR:-$root/../style-storybook}"
for d in "$core" "$style"; do
  [ -f "$d/package.json" ] || { echo "missing private checkout at $d (set VIDEO_CORE_DIR / STYLE_STORYBOOK_DIR)" >&2; exit 1; }
done

out="$(mktemp -d)"
trap 'rm -rf "$out"' EXIT
pack() {
  local dir="$1"
  (cd "$dir" && { [ -d node_modules ] || npm ci --no-audit --no-fund --silent; } && npm run build >/dev/null && npm pack --silent --pack-destination "$out" >/dev/null)
}
pack "$core"
# style-storybook needs video-core on disk to build.
(cd "$style" && { [ -d node_modules ] || npm ci --no-audit --no-fund --silent; } && npm install --no-save --no-audit --no-fund --silent "$out"/winplaybox-video-core-*.tgz)
pack "$style"

cd "$root"
npm install --no-save --no-audit --no-fund --silent "$out"/winplaybox-video-core-*.tgz "$out"/winplaybox-style-storybook-*.tgz
npx video-core-assets public
echo "installed video-core $(node -p 'require("@winplaybox/video-core/package.json").version') + style-storybook $(node -p 'require("@winplaybox/style-storybook/package.json").version')"
