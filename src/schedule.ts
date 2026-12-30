import { CHANNELS, ENABLED_CHANNEL_IDS, channelById, type MindNestChannelId } from "./channel";

const IST = 5.5 * 3600_000;
const DAY = 86_400_000;
const utcDay = (ymd: string) => {
  const [y, m, d] = ymd.split("-").map(Number);
  return Date.UTC(y!, m! - 1, d!);
};

export const dayNumber = (channelId: MindNestChannelId, date: string): number =>
  Math.floor((utcDay(date) - utcDay(channelById(channelId).startDate)) / DAY) + 1;

export const postNumber = (channelId: MindNestChannelId, date: string, slot: number): number => {
  const ch = channelById(channelId);
  return (dayNumber(channelId, date) - 1) * ch.slots.length + slot + 1;
};

export const dateOfPost = (channelId: MindNestChannelId, n: number): string => {
  const ch = channelById(channelId);
  return new Date(utcDay(ch.startDate) + Math.floor((n - 1) / ch.slots.length) * DAY).toISOString().slice(0, 10);
};

export const slotOfPost = (channelId: MindNestChannelId, n: number): number =>
  (n - 1) % channelById(channelId).slots.length;

export const slotTimeISO = (date: string, hhmm: string): string =>
  new Date(`${date}T${hhmm}:00+05:30`).toISOString();
export const todayIST = (now = new Date()): string => new Date(now.getTime() + IST).toISOString().slice(0, 10);

export interface DueSlot {
  channel: MindNestChannelId;
  lang: string;
  n: number;
  date: string;
  slot: number;
  publishAt: string;
}

export interface DueSlotSelection {
  include: DueSlot[];
  skipped: DueSlot[];
}

export function selectDueSlots(
  slots: readonly DueSlot[],
  now: Date,
  hasFable: (n: number) => boolean,
): DueSlotSelection {
  const today = todayIST(now);
  const include: DueSlot[] = [];
  const skipped: DueSlot[] = [];
  for (const slot of slots) {
    const date = dateOfPost(slot.channel, slot.n);
    if (date > today && !hasFable(slot.n)) skipped.push(slot);
    else include.push(slot);
  }
  return { include, skipped };
}

/**
 * Every enabled MindNest channel slot whose IST time falls in [from + lead, from + lead + hours].
 * Disabled languages (en/pt/fr) are never scheduled.
 */
export function dueSlots(
  from: Date,
  hours: number,
  leadMinutes = 15,
  channelIds: readonly MindNestChannelId[] = ENABLED_CHANNEL_IDS,
): DueSlot[] {
  const lo = from.getTime() + leadMinutes * 60_000;
  const hi = lo + hours * 3600_000;
  const out: DueSlot[] = [];
  for (const channelId of channelIds) {
    const ch = CHANNELS[channelId];
    if (ch.disabled || ch.skip) continue;
    for (let d = -1; d <= Math.ceil(hours / 24) + 1; d++) {
      const date = new Date(from.getTime() + IST + d * DAY).toISOString().slice(0, 10);
      if (dayNumber(channelId, date) < 1) continue;
      ch.slots.forEach((hhmm, slot) => {
        const publishAt = slotTimeISO(date, hhmm);
        const t = Date.parse(publishAt);
        if (t >= lo && t <= hi) {
          out.push({ channel: channelId, lang: ch.lang, n: postNumber(channelId, date, slot), date, slot, publishAt });
        }
      });
    }
  }
  return out.sort((a, b) => Date.parse(a.publishAt) - Date.parse(b.publishAt) || a.channel.localeCompare(b.channel));
}
