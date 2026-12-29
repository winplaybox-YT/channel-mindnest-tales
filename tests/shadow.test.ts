import { compareSnapshots, recordDay, ssimFailures, streak, type DayRecord, type SlotSnapshot } from "../src/shadow";

const base: SlotSnapshot = {
  channel: "mindnest-hi",
  date: "2026-11-18",
  slot: 0,
  n: 1,
  publishAt: "2026-11-18T17:30:00+05:30",
  durationFrames: 900,
  meta: {
    title: "Test | MindNest Tales #1 #shorts",
    description: "Desc",
    tags: ["mindnest tales", "chintu"],
    caption: "Cap",
    language: "hi",
    categoryId: "1",
    madeForKids: false,
  },
};

describe("shadow comparison", () => {
  test("identical snapshots produce no diffs and ±1 frame is tolerated", () => {
    expect(compareSnapshots(base, { ...base })).toEqual([]);
    expect(compareSnapshots(base, { ...base, durationFrames: 901 })).toEqual([]);
    expect(compareSnapshots(base, { ...base, durationFrames: 903 })).toHaveLength(1);
  });

  test("detects metadata diffs", () => {
    const diffs = compareSnapshots(base, {
      ...base,
      meta: { ...base.meta, title: "Changed", madeForKids: true },
    });
    expect(diffs).toContain("meta.title differs");
    expect(diffs).toContain("meta.madeForKids differs");
  });

  test("ssimFailures enforces 0.98 threshold", () => {
    expect(ssimFailures({ "15": 0.995, "120": 0.981 })).toEqual([]);
    expect(ssimFailures({ "15": 0.979, "120": 0.99 })).toHaveLength(1);
  });

  test("ssimFailures rejects comparisons missing an expected frame", () => {
    expect(ssimFailures({ "15": 0.995 })).toContain("frame 120: SSIM missing");
  });

  test("streak counts consecutive passing days", () => {
    const day = (date: string, ok: boolean): DayRecord => ({ date, liveSha: "abc", ok, slots: [] });
    let recs: DayRecord[] = [];
    recs = recordDay(recs, day("2026-11-18", true));
    recs = recordDay(recs, day("2026-11-19", true));
    recs = recordDay(recs, day("2026-11-20", true));
    expect(streak(recs)).toBe(3);
    recs = recordDay(recs, day("2026-11-20", false));
    expect(streak(recs)).toBe(0);
  });
});
