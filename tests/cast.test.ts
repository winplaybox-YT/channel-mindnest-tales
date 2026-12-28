import fs from "node:fs";
import path from "node:path";
import CAST from "../content/mindnest/cast.json";
import {
  MINDNEST_CHARACTERS,
  MINDNEST_LANGS,
  mindNestCast,
  mindNestCharacterLabel,
  mindNestCount,
  mindNestText,
} from "../content/mindnest/fables";

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

describe("MindNest cast integrity & Chintu scarf rules", () => {
  test("every authored fable has a declared cast in cast.json and every member exists in characters", () => {
    const count = mindNestCount();
    expect(count).toBeGreaterThanOrEqual(14);
    for (let n = 1; n <= count; n++) {
      const cast = mindNestCast(n);
      expect(cast.length).toBeGreaterThanOrEqual(1);
      for (const id of cast) {
        expect(MINDNEST_CHARACTERS[id]).toBeDefined();
      }
    }
  });

  test("Chintu keeps his red scarf; Rani and all other characters never inherit Chintu's red scarf", () => {
    expect(CAST.characters.chintu.look.toLowerCase()).toContain("red scarf");
    for (const [id, char] of Object.entries(CAST.characters)) {
      if (id === "chintu") continue;
      const look = char.look.toLowerCase();
      // Other characters must not wear Chintu's red scarf (explicit "no scarf" reminders are fine).
      if (look.includes("red scarf")) {
        expect(look).toMatch(/no\s+(?:red\s+)?scarf/);
      }
    }
    const fablesSrc = fs.readFileSync(path.resolve(__dirname, "../content/mindnest/fables.ts"), "utf8");
    expect(fablesSrc).toContain('const CHINTU = (x: number, y: number, mood = "happy", layer: Partial<StoryLayer> = {}) => A("cheetah", x, y, { small: true, mood, scarf: "#F0533F" }, layer);');
    expect(fablesSrc).toContain('const RANI = (x: number, y: number, mood = "happy", layer: Partial<StoryLayer> = {}) => A("cheetah", x, y, { mood }, layer);');
  });

  test("every language script names only characters declared in that fable's cast", () => {
    const namedCharacters = Object.keys(MINDNEST_CHARACTERS).filter((id) => !MINDNEST_CHARACTERS[id]!.words && id !== "butterfly");
    for (let n = 1; n <= mindNestCount(); n++) {
      const allowed = new Set(mindNestCast(n));
      for (const lang of MINDNEST_LANGS) {
        const t = mindNestText(lang, n);
        const body = `${t.title.join(" ")} ${t.story.join(" ")} ${t.moral.join(" ")}`;
        for (const id of namedCharacters) {
          if (allowed.has(id)) continue;
          const label = mindNestCharacterLabel(id, lang);
          if (!label || label.length < 3) continue;
          const re = /^[A-Za-z]+$/.test(label) ? new RegExp(`\\b${escapeRegExp(label)}\\b`, "i") : new RegExp(escapeRegExp(label));
          expect(re.test(body)).toBe(false);
        }
      }
    }
  });
});
