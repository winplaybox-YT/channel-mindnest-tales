import { CHANNEL_IDS, CHANNELS, DISABLED_MINDNEST_LANGS, ENABLED_CHANNEL_IDS } from "../src/channel";
import { hasFable, mindNestCount } from "../content/mindnest/fables";
import { dateOfPost, dayNumber, dueSlots, postNumber, selectDueSlots, slotOfPost, slotTimeISO, todayIST, type DueSlot } from "../src/schedule";

const dueSlot = (n: number): DueSlot => {
  const channel = "mindnest-de";
  const date = dateOfPost(channel, n);
  const slot = slotOfPost(channel, n);
  return {
    channel,
    lang: "de",
    n,
    date,
    slot,
    publishAt: slotTimeISO(date, CHANNELS[channel].slots[slot]!),
  };
};

const dayBefore = (date: string): string =>
  new Date(Date.parse(`${date}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
const istNoon = (date: string): Date => new Date(`${date}T06:30:00Z`);
const ist0010 = (date: string): Date => new Date(`${dayBefore(date)}T18:40:00Z`);

describe("MindNest 11-language schedule", () => {
  test("owns all 11 MindNest config ids with en/pt/fr disabled", () => {
    expect(CHANNEL_IDS).toHaveLength(11);
    expect(ENABLED_CHANNEL_IDS).toHaveLength(8);
    for (const lang of ["en", "pt", "fr"] as const) {
      expect(DISABLED_MINDNEST_LANGS.has(lang)).toBe(true);
      expect(CHANNELS[`mindnest-${lang}`].disabled).toBe(true);
      expect(CHANNELS[`mindnest-${lang}`].startDate).toBe("2099-01-01");
      expect(CHANNELS[`mindnest-${lang}`].skip?.()).toContain("disabled");
    }
    for (const id of ENABLED_CHANNEL_IDS) {
      expect(CHANNELS[id].disabled).toBe(false);
      expect(CHANNELS[id].startDate).toBe("2026-12-14");
    }
  });

  test("postNumber and dateOfPost round-trip for n = 1..60 on every channel", () => {
    for (const id of CHANNEL_IDS) {
      for (let n = 1; n <= 60; n++) {
        const d = dateOfPost(id, n);
        const s = slotOfPost(id, n);
        expect(postNumber(id, d, s)).toBe(n);
      }
      expect(dayNumber(id, CHANNELS[id].startDate)).toBe(1);
    }
  });

  test("dueSlots schedules enabled channels in IST and never schedules disabled en/pt/fr", () => {
    const from = new Date("2026-12-14T00:00:00+05:30");
    const slots = dueSlots(from, 24, 15);
    expect(slots).toHaveLength(8);
    const ids = new Set(slots.map((s) => s.channel));
    expect(ids.has("mindnest-en")).toBe(false);
    expect(ids.has("mindnest-pt")).toBe(false);
    expect(ids.has("mindnest-fr")).toBe(false);
    for (const s of slots) {
      expect(s.n).toBe(1);
      expect(s.date).toBe("2026-12-14");
      expect(s.publishAt).toBe(slotTimeISO("2026-12-14", CHANNELS[s.channel].slots[0]!));
    }
  });

  test("drops future slots only when their fable has not been synced", () => {
    const futureMissing = dueSlot(mindNestCount() + 1);
    const now = istNoon(dayBefore(futureMissing.date));
    expect(todayIST(now)).toBe(dayBefore(futureMissing.date));
    expect(futureMissing.date > todayIST(now)).toBe(true);

    const todayMissing = dueSlot(mindNestCount() + 1);
    const today = istNoon(todayMissing.date);
    expect(todayIST(today)).toBe(todayMissing.date);

    const futurePresent = dueSlot(mindNestCount());
    const beforePresent = istNoon(dayBefore(futurePresent.date));
    expect(futurePresent.date > todayIST(beforePresent)).toBe(true);

    const missingFuture = selectDueSlots([futureMissing], now, hasFable);
    expect(missingFuture.include).toEqual([]);
    expect(missingFuture.skipped).toEqual([futureMissing]);

    const todaySelection = selectDueSlots([todayMissing], today, hasFable);
    expect(todaySelection.include).toEqual([todayMissing]);
    expect(todaySelection.skipped).toEqual([]);

    const presentSelection = selectDueSlots([futurePresent], beforePresent, hasFable);
    expect(presentSelection.include).toEqual([futurePresent]);
    expect(presentSelection.skipped).toEqual([]);
  });

  test("uses the IST date at midnight when filtering future missing fables", () => {
    const todayMissing = dueSlot(mindNestCount() + 1);
    const futureMissing = dueSlot(mindNestCount() + 2);
    const now = ist0010(todayMissing.date);
    expect(todayIST(now)).toBe(todayMissing.date);
    expect(futureMissing.date > todayIST(now)).toBe(true);

    const selection = selectDueSlots([todayMissing, futureMissing], now, hasFable);
    expect(selection.include).toEqual([todayMissing]);
    expect(selection.skipped).toEqual([futureMissing]);
  });
});
