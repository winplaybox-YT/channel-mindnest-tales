import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { MINDNEST_LANGS } from "../src/channel";
import { MINDNEST_VOICES, qaAudio, qaVoice, voiceLinesForScenes } from "../src/voice";

describe("MindNest voice profiles and QA", () => {
  test("every MindNest language has an Edge Neural voice at -6%", () => {
    for (const lang of MINDNEST_LANGS) {
      expect(MINDNEST_VOICES[lang].voice).toMatch(/Neural$/);
      expect(MINDNEST_VOICES[lang].rate).toBe("-6%");
    }
  });

  test("voiceLinesForScenes maps 7 episode scenes to scene-1..7.wav", () => {
    const lines = voiceLinesForScenes([{ narration: "A" }, { narration: "B" }]);
    expect(lines).toEqual([
      { file: "scene-1.wav", text: "A" },
      { file: "scene-2.wav", text: "B" },
    ]);
  });

  test("qaVoice catches missing, tiny, and out-of-range clips", () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "mn-voice-"));
    try {
      fs.writeFileSync(path.join(tmp, "scene-1.wav"), Buffer.alloc(2000));
      fs.writeFileSync(path.join(tmp, "scene-2.wav"), Buffer.alloc(100));
      const err = qaVoice(tmp, ["scene-1.wav", "scene-2.wav", "scene-3.wav"], () => 2.5);
      expect(err).toHaveLength(2);
      expect(err[0]).toMatch(/too small/);
      expect(err[1]).toMatch(/missing/);
      expect(qaVoice(tmp, ["scene-1.wav"], () => 2.5)).toEqual([]);
      expect(qaVoice(tmp, ["scene-1.wav"], () => 0.1)[0]).toMatch(/duration/);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  test("qaAudio checks LUFS bounds", () => {
    expect(qaAudio(-14.2)).toEqual([]);
    expect(qaAudio(-14.0)).toEqual([]);
    expect(qaAudio(-35)).toHaveLength(1);
    expect(qaAudio(NaN)).toHaveLength(1);
  });
});
