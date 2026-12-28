import { runUpload } from "../scripts/upload";
import * as ledger from "../src/ledger";

const mockLedgerRecord = jest.fn();
const mockUploadYouTube = jest.fn();

jest.mock(
  "@winplaybox/video-core/publish",
  () => ({
    ledgerRecord: (...args: unknown[]) => mockLedgerRecord(...args),
    uploadYouTube: (...args: unknown[]) => mockUploadYouTube(...args),
  }),
  { virtual: true },
);

const liveEnv: NodeJS.ProcessEnv = {
  PUBLISH_MODE: "live",
  SUPABASE_URL: "https://supabase.example.invalid",
  SUPABASE_SERVICE_ROLE_KEY: "test-service-role",
  YT_TOKEN_MINDNEST_HI: "test-token-json",
  YT_CLIENT_SECRET_JSON: "test-client-json",
};

beforeEach(() => {
  jest.clearAllMocks();
  mockLedgerRecord.mockResolvedValue(undefined);
  mockUploadYouTube.mockResolvedValue("yt-video-1");
  jest.spyOn(console, "log").mockImplementation(() => {});
  jest.spyOn(ledger, "ledgerStatus").mockResolvedValue([]);
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe("upload script safety", () => {
  test("defaults to dry and uploads nothing", async () => {
    await runUpload(["--channel", "mindnest-hi", "--n", "1"], {});
    expect(mockUploadYouTube).not.toHaveBeenCalled();
  });

  test("refuses disabled channels (en/pt/fr) even in live mode", async () => {
    await expect(runUpload(["--channel", "mindnest-en", "--n", "1"], liveEnv)).rejects.toThrow(/disabled/i);
    await expect(runUpload(["--channel", "mindnest-pt", "--n", "1"], liveEnv)).rejects.toThrow(/disabled/i);
    await expect(runUpload(["--channel", "mindnest-fr", "--n", "1"], liveEnv)).rejects.toThrow(/disabled/i);
    expect(mockUploadYouTube).not.toHaveBeenCalled();
  });

  test("refuses live mode when per-language secret is missing", async () => {
    await expect(runUpload(["--channel", "mindnest-es", "--n", "1"], liveEnv)).rejects.toThrow(/YT_TOKEN_MINDNEST_ES/);
  });

  test("uploads and records ledger in live mode for an enabled channel", async () => {
    await runUpload(["--channel", "mindnest-hi", "--n", "1"], liveEnv);
    expect(mockUploadYouTube).toHaveBeenCalledTimes(1);
    expect(mockLedgerRecord).toHaveBeenCalledWith(
      expect.objectContaining({ channel: "mindnest-hi", n: 1, status: "DONE", youtubeId: "yt-video-1" }),
      liveEnv,
    );
  });
});
