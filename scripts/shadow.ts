/**
 * Side-by-side shadow comparison against live Winplaybox/Remotion:
 *   npx tsx scripts/shadow.ts --live ../Remotion [--date YYYY-MM-DD] [--n 1] [--out output/shadow.json]
 *
 * Compares schedule/metadata snapshots across all enabled MindNest channels (never disabled en/pt/fr),
 * plus rendered frame SSIM against Winplaybox/Remotion at the pinned SHA.
 */
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { EPISODE_FPS, episodeDuration } from "@winplaybox/style-storybook";
import { mindNestCount } from "../content/mindnest/fables";
import { CHANNELS, ENABLED_CHANNEL_IDS, meta, type MindNestChannelId } from "../src/channel";
import { resolve } from "../src/resolve";
import { postNumber, slotTimeISO, todayIST } from "../src/schedule";
import {
  compareSnapshots,
  MIN_SSIM,
  ssimFailures,
  type DayRecord,
  type SlotResult,
  type SlotSnapshot,
} from "../src/shadow";

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

const liveDir = path.resolve(arg("--live") ?? "../Remotion");
const date = arg("--date") ?? todayIST();
const explicitN = arg("--n") ? Number(arg("--n")) : undefined;
const outFile = arg("--out") ?? "output/shadow.json";

const liveSha = execFileSync("git", ["-C", liveDir, "rev-parse", "HEAD"], { encoding: "utf8" }).trim();
const count = mindNestCount();

// Pick which fable number to render-compare: today's scheduled post if it is authored (1..count), else latest authored fable.
function pickFable(channelId: MindNestChannelId): { n: number; scheduledN: number } {
  const scheduledN = postNumber(channelId, date, 0);
  if (explicitN !== undefined) return { n: explicitN, scheduledN };
  if (scheduledN >= 1 && scheduledN <= count) return { n: scheduledN, scheduledN };
  return { n: count, scheduledN };
}

// Compute live snapshots from Winplaybox/Remotion (read-only) using our node_modules for tsx/zod.
const liveScript = `
import { CHANNELS, postNumber, slotTimeISO } from ${JSON.stringify(path.join(liveDir, "channels/channels"))};
import { episodeDuration, EPISODE_FPS } from ${JSON.stringify(path.join(liveDir, "engines/story-visual-v2/src/index"))};
const items = JSON.parse(process.argv[1]);
const out = items.map(({ channel, n, date }) => {
  const cfg = CHANNELS[channel];
  const props = cfg.resolve(n);
  return {
    channel,
    date,
    slot: 0,
    n,
    scheduledN: postNumber(channel, date, 0),
    publishAt: slotTimeISO(date, cfg.slots[0]),
    durationFrames: episodeDuration(props, EPISODE_FPS),
    meta: cfg.meta(n),
    props,
  };
});
process.stdout.write(JSON.stringify(out));
`;

const workItems = ENABLED_CHANNEL_IDS.map((channel) => ({ channel, date, ...pickFable(channel) }));
const liveRaw = execFileSync("npx", ["tsx", "-e", liveScript, JSON.stringify(workItems)], {
  encoding: "utf8",
  env: { ...process.env, NODE_PATH: path.resolve("node_modules") },
});
const liveItems = JSON.parse(liveRaw) as Array<SlotSnapshot & { scheduledN: number; props: unknown }>;

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "mindnest-shadow-"));
try {
  // Bundle our channel once
  execFileSync("npx", ["remotion", "bundle", "src/index.tsx", "--out-dir", path.join(tmp, "new-bundle")], {
    stdio: "pipe",
  });
  // Bundle live Remotion once (read-only)
  const liveRoot = path.join(liveDir, "apps/studio/src/remotion/Root.tsx");
  const liveBundle = path.join(tmp, "live-bundle");
  const canRenderLive = fs.existsSync(path.join(liveDir, "node_modules")) || Boolean(process.env.LIVE_BUNDLE_DIR);
  const liveBundleDir = process.env.LIVE_BUNDLE_DIR || liveBundle;
  if (!process.env.LIVE_BUNDLE_DIR && canRenderLive) {
    execFileSync("npx", ["remotion", "bundle", liveRoot, "--out-dir", liveBundleDir], {
      cwd: liveDir,
      stdio: "pipe",
    });
  }

  const FRAMES = [15, 120];
  const slots: SlotResult[] = [];

  for (const live of liveItems) {
    const channelId = live.channel as MindNestChannelId;
    const ch = CHANNELS[channelId];
    const t0 = Date.now();
    const newProps = resolve(channelId, live.n, { requireArt: true });
    const newSnap: SlotSnapshot = {
      channel: channelId,
      date,
      slot: 0,
      n: live.n,
      publishAt: slotTimeISO(date, ch.slots[0]!),
      durationFrames: episodeDuration(newProps, EPISODE_FPS),
      meta: meta(channelId, live.n),
    };
    const diffs = compareSnapshots(newSnap, live);
    const localScheduled = postNumber(channelId, date, 0);
    if (localScheduled !== live.scheduledN) {
      diffs.push(`scheduled postNumber(${date}): ${localScheduled} !== ${live.scheduledN}`);
    }

    const ssim: Record<string, number> = {};
    const newPropsFile = path.join(tmp, `${channelId}-new.json`);
    fs.writeFileSync(newPropsFile, JSON.stringify(newProps));

    if (canRenderLive) {
      const livePropsFile = path.join(tmp, `${channelId}-live.json`);
      fs.writeFileSync(livePropsFile, JSON.stringify(live.props));
      for (const f of FRAMES) {
        const a = path.join(tmp, `${channelId}-new-${f}.png`);
        const b = path.join(tmp, `${channelId}-live-${f}.png`);
        execFileSync(
          "npx",
          ["remotion", "still", path.join(tmp, "new-bundle"), "MindNestEpisodeV2", a, `--props=${newPropsFile}`, `--frame=${f}`, "--gl=angle", "--log=error"],
          { stdio: "pipe" },
        );
        execFileSync(
          "npx",
          ["remotion", "still", liveBundleDir, "MindNestEpisodeV2", b, `--props=${livePropsFile}`, `--frame=${f}`, "--gl=angle", "--log=error"],
          { cwd: liveDir, stdio: "pipe" },
        );
        const res = spawnSync("ffmpeg", ["-i", b, "-i", a, "-lavfi", "ssim", "-f", "null", "-"], {
          encoding: "utf8",
        });
        if (res.error) throw res.error;
        if (res.status !== 0) throw new Error(`ffmpeg ssim failed (exit ${res.status}): ${(res.stderr ?? "").slice(-300)}`);
        const m = (res.stderr ?? "").match(/All:([0-9.]+)/);
        ssim[String(f)] = m ? Number(m[1]) : 0;
      }
    } else {
      // Compare against committed golden stills if live Remotion node_modules are not installed in this runner
      const goldenDir = path.resolve("tests/golden/frames");
      for (const f of FRAMES) {
        const ref = path.join(goldenDir, `${channelId}-f${live.n}-${f}.png`);
        if (!fs.existsSync(ref)) continue;
        const a = path.join(tmp, `${channelId}-new-${f}.png`);
        execFileSync(
          "npx",
          ["remotion", "still", path.join(tmp, "new-bundle"), "MindNestEpisodeV2", a, `--props=${newPropsFile}`, `--frame=${f}`, "--gl=angle", "--log=error"],
          { stdio: "pipe" },
        );
        const res = spawnSync("ffmpeg", ["-i", ref, "-i", a, "-lavfi", "ssim", "-f", "null", "-"], {
          encoding: "utf8",
        });
        if (res.error) throw res.error;
        if (res.status !== 0) throw new Error(`ffmpeg ssim failed (exit ${res.status}): ${(res.stderr ?? "").slice(-300)}`);
        const m = (res.stderr ?? "").match(/All:([0-9.]+)/);
        ssim[String(f)] = m ? Number(m[1]) : 0;
      }
    }

    const ssimErr = ssimFailures(ssim, MIN_SSIM);
    const allDiffs = [...diffs, ...ssimErr];
    const renderSeconds = Math.round(((Date.now() - t0) / 1000) * 10) / 10;
    slots.push({ channel: channelId, slot: 0, n: live.n, diffs: allDiffs, ssim, renderSeconds, ok: allDiffs.length === 0 });
    console.log(
      `[shadow] ${channelId} fable #${live.n}: ${allDiffs.length === 0 ? "PASS" : "FAIL"} (${renderSeconds}s)` +
        (Object.keys(ssim).length ? ` ssim=${JSON.stringify(ssim)}` : ""),
    );
  }

  const record: DayRecord = { date, liveSha, ok: slots.every((s) => s.ok), slots };
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, JSON.stringify(record, null, 2) + "\n");
  if (!record.ok) {
    console.error("[shadow] FAILED:", JSON.stringify(slots.filter((s) => !s.ok), null, 2));
    process.exit(1);
  }
  console.log(`[shadow] ${date} PASS across ${slots.length} enabled channels`);
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
