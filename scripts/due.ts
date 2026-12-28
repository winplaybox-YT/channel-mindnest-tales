import { dueSlots } from "../src/schedule";

const arg = (name: string, fallback: number) => {
  const i = process.argv.indexOf(name);
  return i >= 0 ? Number(process.argv[i + 1]) : fallback;
};

const slots = dueSlots(new Date(), arg("--hours", 36), arg("--lead", 15));
const mode = process.env.PUBLISH_MODE || "dry";
const include = slots.map((s) => ({ ...s, mode }));
process.stdout.write(JSON.stringify({ include }) + "\n");
