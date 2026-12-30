import { hasFable } from "../content/mindnest/fables";
import { dueSlots, selectDueSlots } from "../src/schedule";

const arg = (name: string, fallback: number) => {
  const i = process.argv.indexOf(name);
  return i >= 0 ? Number(process.argv[i + 1]) : fallback;
};

const now = new Date();
const { include: slots, skipped } = selectDueSlots(
  dueSlots(now, arg("--hours", 36), arg("--lead", 15)),
  now,
  hasFable,
);
for (const slot of skipped) {
  process.stderr.write(`[due] skip ${slot.channel} n=${slot.n} ${slot.date}: fable not synced yet\n`);
}
const mode = process.env.PUBLISH_MODE || "dry";
const include = slots.map((s) => ({ ...s, mode }));
process.stdout.write(JSON.stringify({ include }) + "\n");
