/**
 * Renders one MindNest post:
 *   npx tsx scripts/post.ts --channel mindnest-hi --n 1
 *   npx tsx scripts/post.ts --channel mindnest-hi --date 2026-11-18 --slot 0
 * Generates per-scene Edge TTS clips, fits scene durations to voice, renders MindNestEpisodeV2,
 * normalizes loudness to -14 LUFS, writes output/<channel>-post-NNN.{mp4,meta.json}, and runs QA.
 * Defaults to PUBLISH_MODE=dry; never uploads unless PUBLISH_MODE=live.
 */
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { EPISODE_FPS, episodeDuration } from "@winplaybox/style-storybook";
import { channelById, meta, type MindNestChannelId } from "../src/channel";
import { qaMeta, qaVideo, type VideoProbe } from "../src/qa";
import { resolve } from "../src/resolve";
import { dateOfPost, postNumber, slotOfPost, slotTimeISO } from "../src/schedule";
import { MINDNEST_VOICES, qaAudio, qaVoice, voiceLinesForScenes } from "../src/voice";

const mode = process.env.PUBLISH_MODE || "dry";
if (mode !== "dry" && mode !== "live") throw new Error(`PUBLISH_MODE=${mode}: expected dry or live`);

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

const channelId = (arg("--channel") ?? "mindnest-hi") as MindNestChannelId;
const ch = channelById(channelId);
const nArg = arg("--n");
const date = arg("--date");
const slot = Number(arg("--slot") ?? 0);
const n = nArg ? Number(nArg) : date ? postNumber(channelId, date, slot) : NaN;
if (!Number.isInteger(n) || n < 1) {
  throw new Error("usage: scripts/post.ts --channel <id> --n <post> | --channel <id> --date YYYY-MM-DD [--slot 0]");
}

const postDate = date ?? dateOfPost(channelId, n);
const postSlot = date ? slot : slotOfPost(channelId, n);
const publishAt = slotTimeISO(postDate, ch.slots[postSlot]!);
const postTag = `post-${String(n).padStart(3, "0")}`;
const tag = `${channelId}-${postTag}`;

const outDir = path.resolve("output");
fs.mkdirSync(outDir, { recursive: true });
const video = path.join(outDir, `${tag}.mp4`);
const propsFile = path.join(outDir, `${tag}.props.json`);
const voiceSpec = path.join(outDir, `${tag}.voice.json`);
const audioRel = `audio/${channelId}/${postTag}`;
const audioDir = path.resolve("public", audioRel);

const probeDuration = (file: string): number =>
  Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file]).toString().trim());

function measureLoudness(file: string): number {
  const res = spawnSync(
    "ffmpeg",
    ["-hide_banner", "-i", file, "-af", "loudnorm=print_format=json", "-f", "null", "-"],
    { encoding: "utf8" },
  );
  const m = (res.stderr ?? "").match(/"input_i"\s*:\s*"([^"]+)"/);
  return m ? Number(m[1]) : NaN;
}

function probeVideo(file: string): VideoProbe {
  const j = JSON.parse(
    execFileSync("ffprobe", ["-v", "error", "-show_streams", "-show_format", "-of", "json", file], { encoding: "utf8" }),
  );
  const v = j.streams.find((s: { codec_type: string }) => s.codec_type === "video");
  const [num, den] = String(v.r_frame_rate).split("/").map(Number);
  return {
    width: v.width,
    height: v.height,
    fps: num! / (den || 1),
    duration: Number(j.format.duration),
    hasAudio: j.streams.some((s: { codec_type: string }) => s.codec_type === "audio"),
    bytes: fs.statSync(file).size,
  };
}

const props = resolve(channelId, n, { requireArt: true });
const m = meta(channelId, n);
const metaErr = qaMeta(m);
if (metaErr.length) throw new Error(`meta QA failed: ${metaErr.join("; ")}`);

const lines = voiceLinesForScenes(props.scenes);
const skipVoice = process.env.SKIP_VOICE === "1";
if (!skipVoice) {
  const profile = MINDNEST_VOICES[ch.lang];
  fs.writeFileSync(voiceSpec, JSON.stringify(lines, null, 2));
  execFileSync(
    process.env.PYTHON || "python3",
    ["scripts/voice.py", "--spec", voiceSpec, "--out", audioDir, "--voice", profile.voice, `--rate=${profile.rate}`],
    { stdio: "inherit" },
  );
  const voiceErr = qaVoice(audioDir, lines.map((l) => l.file), probeDuration);
  if (voiceErr.length) throw new Error(`voice QA failed: ${voiceErr.join("; ")}`);

  props.scenes.forEach((s, i) => {
    const rel = `${audioRel}/scene-${i + 1}.wav`;
    const abs = path.resolve("public", rel);
    const dur = probeDuration(abs);
    s.audio = rel;
    s.audioSeconds = dur;
    const need = Math.round((dur + 0.4) * 10) / 10;
    if (need > s.seconds) s.seconds = need;
  });
}

fs.writeFileSync(propsFile, JSON.stringify(props));
const expectedSec = episodeDuration(props, EPISODE_FPS) / EPISODE_FPS;

const rawVideo = path.join(outDir, `${tag}.raw.mp4`);
execFileSync(
  "npx",
  [
    "remotion",
    "render",
    "src/index.tsx",
    ch.composition,
    rawVideo,
    `--props=${propsFile}`,
    "--codec=h264",
    "--audio-codec=aac",
    "--audio-bitrate=192k",
    "--gl=angle",
    "--log=error",
  ],
  { stdio: "inherit" },
);

// Normalize master loudness to -14 LUFS (Shorts/Reels target) while keeping video stream byte-identical.
execFileSync(
  "ffmpeg",
  [
    "-y",
    "-loglevel",
    "error",
    "-i",
    rawVideo,
    "-c:v",
    "copy",
    "-af",
    "loudnorm=I=-14:TP=-1.5:LRA=11",
    "-c:a",
    "aac",
    "-b:a",
    "192k",
    "-ar",
    "48000",
    "-movflags",
    "+faststart",
    video,
  ],
  { stdio: "inherit" },
);
fs.unlinkSync(rawVideo);

const vErr = qaVideo(probeVideo(video), expectedSec);
if (vErr.length) throw new Error(`video QA failed: ${vErr.join("; ")}`);
const lufs = measureLoudness(video);
const aErr = qaAudio(lufs);
if (aErr.length) throw new Error(`audio QA failed: ${aErr.join("; ")}`);

fs.writeFileSync(
  path.join(outDir, `${tag}.meta.json`),
  JSON.stringify({ channel: channelId, lang: ch.lang, n, date: postDate, slot: postSlot, publishAt, mode, lufs, meta: m }, null, 2),
);
console.log(
  `[${channelId}] #${n} (${postDate} slot ${postSlot}) -> ${video} (${expectedSec.toFixed(1)}s, ${lufs.toFixed(1)} LUFS) [${mode}]`,
);
