import { ledgerRecord, uploadYouTube, type YouTubePostMeta } from "@winplaybox/video-core/publish";
import { channelById, meta, type MindNestChannelId } from "../src/channel";
import { decide, ledgerEnabled, ledgerStatus, type SlotKey } from "../src/ledger";
import { dateOfPost, slotOfPost, slotTimeISO } from "../src/schedule";

const tag = (channelId: MindNestChannelId, n: number) => `${channelId}-post-${String(n).padStart(3, "0")}`;
const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

function arg(args: string[], name: string): string | undefined {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
}

export async function runUpload(args = process.argv.slice(2), env = process.env): Promise<void> {
  const mode = env.PUBLISH_MODE || "dry";
  if (mode === "dry") {
    console.log("dry, nothing uploaded");
    return;
  }
  if (mode !== "live") throw new Error(`PUBLISH_MODE=${mode}: expected dry or live`);

  const channelId = arg(args, "--channel") as MindNestChannelId | undefined;
  const n = Number(arg(args, "--n"));
  if (!channelId || !Number.isInteger(n) || n < 1) {
    throw new Error("usage: scripts/upload.ts --channel <id> --n <post>");
  }
  const ch = channelById(channelId);
  if (ch.disabled) throw new Error(`channel ${channelId} is disabled; refusing upload`);

  const tokenVal = env[ch.youtubeTokenSecret];
  const clientVal = env[ch.youtubeClientSecret] || env.YT_CLIENT_SECRET_JSON;
  const missing = [
    ...(!env.SUPABASE_URL ? ["SUPABASE_URL"] : []),
    ...(!env.SUPABASE_SERVICE_ROLE_KEY ? ["SUPABASE_SERVICE_ROLE_KEY"] : []),
    ...(!tokenVal ? [ch.youtubeTokenSecret] : []),
    ...(!clientVal ? [`${ch.youtubeClientSecret} or YT_CLIENT_SECRET_JSON`] : []),
  ];
  if (missing.length) throw new Error(`missing required environment variable(s): ${missing.join(", ")}`);
  if (!ledgerEnabled(env)) throw new Error("missing required Supabase ledger settings");

  const date = dateOfPost(channelId, n);
  const slot = slotOfPost(channelId, n);
  const key: SlotKey = { channel: channelId, date, slot };
  let rows;
  try {
    rows = await ledgerStatus([key], env);
  } catch (error) {
    throw new Error(`ledger read failed; refusing upload: ${message(error)}`);
  }
  const row = rows.find((c) => c.channel === key.channel && c.date === key.date && c.slot === key.slot);
  const decision = decide(n, row);
  if (decision.action === "skip") {
    console.log(`[upload] ${channelId} #${n} ${date} slot ${slot}: skipped (${decision.reason})`);
    return;
  }

  const postMeta = meta(channelId, n);
  const youtubeMeta: YouTubePostMeta = {
    title: postMeta.title,
    description: postMeta.description,
    tags: postMeta.tags,
    categoryId: postMeta.categoryId,
    language: postMeta.language,
  };
  const youtubeId = await uploadYouTube({
    video: `output/${tag(channelId, n)}.mp4`,
    meta: youtubeMeta,
    publishAt: slotTimeISO(date, ch.slots[slot]!),
    tokenJson: tokenVal!,
    clientSecretJson: clientVal!,
  });
  try {
    await ledgerRecord({ ...key, n, status: "DONE", youtubeId, meta: "pending" }, env);
  } catch (error) {
    throw new Error(`YouTube upload succeeded as ${youtubeId}, but ledger recording failed: ${message(error)}`);
  }
  console.log(`[upload] ${channelId} #${n} ${date} slot ${slot}: uploaded as ${youtubeId}; social fan-out remains pending`);
}

export async function main(args = process.argv.slice(2), env = process.env): Promise<void> {
  try {
    await runUpload(args, env);
  } catch (error) {
    console.error(`[upload] ${message(error)}`);
    process.exitCode = 1;
  }
}

if (require.main === module) void main();
