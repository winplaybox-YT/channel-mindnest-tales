#!/usr/bin/env bash
# Golden frame parity check: compares rendered MindNestEpisodeV2 stills from this repo against golden stills rendered
# from Winplaybox/Remotion at versions.json#remotion-live (requires SSIM >= 0.98 on every frame, none < 0.95).
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
min="${MIN_SSIM:-0.98}"
golden="$root/tests/golden/frames"
[ -d "$golden" ] || { echo "missing golden frames at $golden" >&2; exit 1; }

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

cd "$root"
npx remotion bundle src/index.tsx --out-dir "$tmp/bundle" >/dev/null

# Pairs of (channel, fable, frame) matching tests/golden/frames/<channel>-f<n>-<frame>.png
for ref in "$golden"/*.png; do
  base="$(basename "$ref" .png)"
  # Parse mindnest-<lang>-f<n>-<frame>
  ch="${base%-f*-*}"
  rest="${base#"$ch"-f}"
  n="${rest%-*}"
  frame="${rest##*-}"

  props="$tmp/$base.props.json"
  npx tsx -e "
    import fs from 'node:fs';
    import { resolve } from './src/resolve';
    fs.writeFileSync('$props', JSON.stringify(resolve('$ch' as any, $n, { requireArt: true })));
  "
  out="$tmp/$base.png"
  npx remotion still "$tmp/bundle" MindNestEpisodeV2 "$out" --props="$props" --frame="$frame" --gl=angle --log=error >/dev/null
  ssim="$(ffmpeg -i "$ref" -i "$out" -lavfi ssim -f null - 2>&1 | sed -n 's/.*All:\([0-9.]*\).*/\1/p' | tail -1)"
  echo "golden $base: SSIM=$ssim (min $min)"
  awk -v s="$ssim" -v m="$min" 'BEGIN { exit !(s+0 >= m+0) }' || { echo "FAIL $base: SSIM $ssim < $min" >&2; exit 1; }
done
echo "all golden frames passed (SSIM >= $min)"
