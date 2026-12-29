import type { PostMeta } from "./channel";

export const SHADOW_DAYS = 7;
export const MIN_SSIM = 0.98;
export const SHADOW_FRAMES = [15, 120] as const;

export interface SlotSnapshot {
  channel: string;
  date: string;
  slot: number;
  n: number;
  publishAt: string;
  durationFrames: number;
  meta: PostMeta;
}

export interface SlotResult {
  channel: string;
  slot: number;
  n: number;
  diffs: string[];
  ssim: Record<string, number>;
  renderSeconds: number;
  ok: boolean;
}

export interface DayRecord {
  date: string;
  liveSha: string;
  ok: boolean;
  slots: SlotResult[];
}

export function compareSnapshots(a: SlotSnapshot, b: SlotSnapshot): string[] {
  const d: string[] = [];
  if (a.channel !== b.channel) d.push(`channel: ${a.channel} !== ${b.channel}`);
  if (a.n !== b.n) d.push(`n: ${a.n} !== ${b.n}`);
  if (a.publishAt !== b.publishAt) d.push(`publishAt: ${a.publishAt} !== ${b.publishAt}`);
  if (Math.abs(a.durationFrames - b.durationFrames) > 1) {
    d.push(`durationFrames: ${a.durationFrames} !== ${b.durationFrames}`);
  }
  for (const k of ["title", "description", "caption", "language", "categoryId", "madeForKids"] as const) {
    if (a.meta[k] !== b.meta[k]) d.push(`meta.${k} differs`);
  }
  if (JSON.stringify(a.meta.tags) !== JSON.stringify(b.meta.tags)) d.push("meta.tags differs");
  return d;
}

export function ssimFailures(
  ssim: Record<string, number>,
  min = MIN_SSIM,
  frames: readonly number[] = SHADOW_FRAMES,
): string[] {
  return frames.flatMap((frame) => {
    const key = String(frame);
    if (!Object.prototype.hasOwnProperty.call(ssim, key)) return [`frame ${frame}: SSIM missing`];
    const value = ssim[key]!;
    return value >= min ? [] : [`frame ${frame}: SSIM ${value} < ${min}`];
  });
}

export function streak(records: DayRecord[]): number {
  const byDate = new Map(records.map((r) => [r.date, r]));
  const dates = [...byDate.keys()].sort().reverse();
  let n = 0;
  for (let i = 0; i < dates.length; i++) {
    const r = byDate.get(dates[i]!)!;
    if (!r.ok) break;
    if (i > 0 && Date.parse(dates[i - 1]!) - Date.parse(dates[i]!) !== 86_400_000) break;
    n++;
  }
  return n;
}

export function recordDay(records: DayRecord[], next: DayRecord): DayRecord[] {
  const kept = records.filter((r) => r.date !== next.date);
  return [...kept, next].sort((a, b) => a.date.localeCompare(b.date));
}
