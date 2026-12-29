import { CHANNEL_IDS, CHANNELS, DISABLED_MINDNEST_LANGS, ENABLED_CHANNEL_IDS } from "../src/channel";
import { dateOfPost, dayNumber, dueSlots, postNumber, slotOfPost, slotTimeISO } from "../src/schedule";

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
});
