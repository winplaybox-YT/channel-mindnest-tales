import fs from "node:fs";
import path from "node:path";
import type { MindNestLang } from "./channel";

export interface VoiceProfile {
  voice: string;
  rate: string;
}

export const MINDNEST_VOICES: Record<MindNestLang, VoiceProfile> = {
  hi: { voice: "hi-IN-SwaraNeural", rate: "-6%" },
  es: { voice: "es-MX-DaliaNeural", rate: "-6%" },
  ar: { voice: "ar-EG-SalmaNeural", rate: "-6%" },
  de: { voice: "de-DE-AmalaNeural", rate: "-6%" },
  ja: { voice: "ja-JP-NanamiNeural", rate: "-6%" },
  ko: { voice: "ko-KR-SunHiNeural", rate: "-6%" },
  en: { voice: "en-US-AnaNeural", rate: "-6%" },
  pt: { voice: "pt-BR-FranciscaNeural", rate: "-6%" },
  fr: { voice: "fr-FR-DeniseNeural", rate: "-6%" },
  vi: { voice: "vi-VN-HoaiMyNeural", rate: "-6%" },
  fil: { voice: "fil-PH-BlessicaNeural", rate: "-6%" },
};

export interface VoiceLine {
  file: string;
  text: string;
}

export function voiceLinesForScenes(scenes: ReadonlyArray<{ narration: string }>): VoiceLine[] {
  return scenes.map((s, i) => ({ file: `scene-${i + 1}.wav`, text: s.narration }));
}

export function qaVoice(
  dir: string,
  expectedFiles: string[],
  durationOf: (file: string) => number,
): string[] {
  const err: string[] = [];
  for (const name of expectedFiles) {
    const f = path.join(dir, name);
    if (!fs.existsSync(f)) {
      err.push(`voice clip missing: ${name}`);
      continue;
    }
    const bytes = fs.statSync(f).size;
    if (bytes < 1000) {
      err.push(`voice clip too small: ${name} (${bytes} B)`);
      continue;
    }
    const d = durationOf(f);
    if (!(d >= 0.4 && d <= 20)) err.push(`voice clip duration ${d.toFixed(2)}s out of [0.4, 20]: ${name}`);
  }
  return err;
}

export const LOUDNESS_MIN = -26;
export const LOUDNESS_MAX = -10;
export const qaAudio = (lufs: number): string[] =>
  Number.isFinite(lufs) && lufs >= LOUDNESS_MIN && lufs <= LOUDNESS_MAX
    ? []
    : [`audio loudness ${lufs} LUFS out of [${LOUDNESS_MIN}, ${LOUDNESS_MAX}]`];
