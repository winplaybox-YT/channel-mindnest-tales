const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const root = path.resolve(__dirname, "../..");
const args = process.argv.slice(2);
const option = (name) => {
  const index = args.indexOf(name);
  return index < 0 ? undefined : args[index + 1];
};
const positional = args.find((arg, index) => !arg.startsWith("--") && args[index - 1] !== "--live" && args[index - 1] !== "--out");
const liveDir = path.resolve(option("--live") ?? positional ?? process.env.LIVE_REPO_DIR ?? "../Remotion");
const outputPath = path.resolve(option("--out") ?? path.join(__dirname, "remotion-parity.json"));
const expectedSha = process.env.REMOTION_EXPECTED_SHA ?? require(path.join(root, "versions.json"))["remotion-live"];
const liveSha = execFileSync("git", ["-C", liveDir, "rev-parse", "HEAD"], { encoding: "utf8" }).trim();
const liveStatus = execFileSync("git", ["-C", liveDir, "status", "--porcelain", "--untracked-files=no"], {
  encoding: "utf8",
}).trim();

if (liveSha !== expectedSha) throw new Error(`Remotion checkout ${liveSha} does not match pin ${expectedSha}`);
if (liveStatus) throw new Error(`Remotion checkout has tracked changes:\n${liveStatus}`);

process.env.MINDNEST_ENGINE = "v2";
process.env.REPO_VARS = "{}";
for (const lang of ["HI", "ES", "AR", "DE", "JA", "KO", "FIL", "VI"]) {
  process.env[`START_MINDNEST_${lang}`] = "2026-12-14";
}

require("tsx/cjs");
const { CHANNELS, dateOfPost, postNumber, slotTimeISO, startDateOf } = require(path.join(liveDir, "channels/channels.ts"));
const { mindNestCount } = require(path.join(liveDir, "content/mindnest/fables.ts"));
const fableCount = mindNestCount();
const channels = {};

for (const id of Object.keys(CHANNELS).filter((key) => key.startsWith("mindnest-"))) {
  const config = CHANNELS[id];
  const slots = [...config.slots];
  const schedule = Array.from({ length: 60 }, (_, index) => {
    const n = index + 1;
    const slot = (n - 1) % slots.length;
    const date = dateOfPost(id, n);
    return { n, date, slot, postNumber: postNumber(id, date, slot), slotTimeISO: slotTimeISO(date, slots[slot]) };
  });
  const posts = Array.from({ length: fableCount }, (_, index) => {
    const n = index + 1;
    return { n, meta: config.meta(n), resolve: config.resolve(n) };
  });
  channels[id] = {
    id,
    startDate: startDateOf(id),
    slots,
    disabled: Boolean(config.skip),
    schedule,
    posts,
  };
}

fs.writeFileSync(outputPath, JSON.stringify({ source: `Winplaybox/Remotion@${liveSha}`, fableCount, channels }, null, 2) + "\n");
console.log(`Generated MindNest parity fixture from Remotion@${liveSha} (${Object.keys(channels).length} channels, ${fableCount} fables)`);
