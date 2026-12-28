/**
 * Dry ledger check: npx tsx scripts/ledger.ts --channel mindnest-hi --n 1
 * Reads the shared ledger for post n's slot and prints what an upload would do (skip if live already posted it).
 * Writes output/<channel>-post-NNN.ledger.json.
 */
import fs from "node:fs";
import path from "node:path";
import { channelById, type MindNestChannelId } from "../src/channel";
import { decide, ledgerEnabled, ledgerStatus, type SlotKey } from "../src/ledger";
import { dateOfPost, slotOfPost } from "../src/schedule";

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

const channelId = (arg("--channel") ?? "mindnest-hi") as MindNestChannelId;
channelById(channelId);
const n = Number(arg("--n"));
if (!Number.isInteger(n) || n < 1) throw new Error("usage: scripts/ledger.ts --channel <id> --n <post>");

const key: SlotKey = { channel: channelId, date: dateOfPost(channelId, n), slot: slotOfPost(channelId, n) };
const tag = `${channelId}-post-${String(n).padStart(3, "0")}`;

async function main() {
  if (!ledgerEnabled()) {
    const msg = "SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not set";
    if (process.env.LEDGER_OPTIONAL === "1") {
      console.log(`[ledger] ${msg}, skipped`);
      return;
    }
    throw new Error(msg);
  }
  const row = (await ledgerStatus([key])).find(
    (r) => r.channel === key.channel && r.date === key.date && r.slot === key.slot,
  );
  const d = decide(n, row);
  fs.mkdirSync("output", { recursive: true });
  fs.writeFileSync(
    path.join("output", `${tag}.ledger.json`),
    JSON.stringify({ ...key, n, row: row ?? null, decision: d }, null, 2),
  );
  console.log(`[ledger] ${channelId} #${n} ${key.date} slot ${key.slot}: ${d.action} (${d.reason}) (dry, nothing uploaded)`);
}

main().catch((e: Error) => {
  console.error(`[ledger] ${e.message}`);
  process.exit(1);
});
