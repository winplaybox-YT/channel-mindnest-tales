import fs from "node:fs";
import path from "node:path";
import { mindNestCount } from "../content/mindnest/fables";
import { CHANNEL_IDS, CHANNELS, meta, type MindNestChannelId, type PostMeta } from "../src/channel";
import { resolve } from "../src/resolve";
import { dateOfPost, postNumber, slotOfPost, slotTimeISO } from "../src/schedule";

interface GoldenChannel {
  id: MindNestChannelId;
  startDate: string;
  slots: string[];
  disabled: boolean;
  schedule: Array<{ n: number; date: string; slot: number; postNumber: number; slotTimeISO: string }>;
  posts: Array<{ n: number; meta: PostMeta; resolve: ReturnType<typeof resolve> }>;
}

interface GoldenData {
  source: string;
  fableCount: number;
  channels: Record<MindNestChannelId, GoldenChannel>;
}

const golden: GoldenData = JSON.parse(
  fs.readFileSync(path.join(__dirname, "golden/remotion-parity.json"), "utf8"),
);

describe("MindNest parity with Winplaybox/Remotion@e6d70e27df40fb98cee6d5f266030c1a1c4d1bfc", () => {
  test("fable count matches Remotion", () => {
    expect(mindNestCount()).toBe(golden.fableCount);
  });

  for (const id of CHANNEL_IDS) {
    test(`${id}: schedule (n = 1..60), meta and resolve (n = 1..${golden.fableCount}) match Remotion byte-for-byte`, () => {
      const g = golden.channels[id];
      const ch = CHANNELS[id];
      expect(ch.startDate).toBe(g.startDate);
      expect([...ch.slots]).toEqual(g.slots);
      expect(ch.disabled).toBe(g.disabled);

      for (const s of g.schedule) {
        expect(dateOfPost(id, s.n)).toBe(s.date);
        expect(slotOfPost(id, s.n)).toBe(s.slot);
        expect(postNumber(id, s.date, s.slot)).toBe(s.postNumber);
        expect(slotTimeISO(s.date, ch.slots[s.slot]!)).toBe(s.slotTimeISO);
      }

      for (const p of g.posts) {
        expect(meta(id, p.n)).toEqual(p.meta);
        const { style: _unusedLegacyLook, ...expectedProps } = p.resolve;
        expect(resolve(id, p.n, { requireArt: true })).toEqual(expectedProps);
      }

      // Unauthored fables fail closed, matching Remotion.
      expect(() => meta(id, golden.fableCount + 1)).toThrow(/not written yet/);
      expect(() => resolve(id, golden.fableCount + 1)).toThrow(/not written yet/);
    });
  }
});
