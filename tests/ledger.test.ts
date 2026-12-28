import { decide, ledgerEnabled } from "../src/ledger";

describe("ledger decisions", () => {
  test("uploads when no row or previous attempt failed, skips when DONE", () => {
    expect(decide(1, undefined).action).toBe("upload");
    expect(decide(1, { channel: "mindnest-hi", date: "2026-11-18", slot: 0, n: 1, status: "FAILED" }).action).toBe("upload");
    expect(decide(1, { channel: "mindnest-hi", date: "2026-11-18", slot: 0, n: 1, status: "DONE", youtubeId: "yt123" }).action).toBe("skip");
  });

  test("throws on post number mismatch", () => {
    expect(() =>
      decide(2, { channel: "mindnest-hi", date: "2026-11-18", slot: 0, n: 1, status: "DONE" }),
    ).toThrow(/mismatch/);
  });

  test("ledgerEnabled requires both Supabase env vars", () => {
    expect(ledgerEnabled({})).toBe(false);
    expect(ledgerEnabled({ SUPABASE_URL: "https://x.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "k" })).toBe(true);
  });
});
