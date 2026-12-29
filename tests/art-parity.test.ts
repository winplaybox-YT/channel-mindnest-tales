import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  episodeArtFor,
  episodeChunks,
  fablesWithArt,
  FRAME,
  MINDNEST_LANGS,
  SCRIPT,
} from "@winplaybox/style-storybook";
import { mindNestCast, mindNestCount } from "../content/mindnest/fables";
import { resolve } from "../src/resolve";

const PUB = path.resolve(__dirname, "../public");

describe("MindNest V2 art & cast parity", () => {
  const artFor = (n: number) => resolve("mindnest-hi", n).art ?? episodeArtFor("storybook-classic", n);

  test("all authored fables have storybook-classic art and every referenced asset exists in public/mindnest-v2", () => {
    const count = mindNestCount();
    expect(fablesWithArt("storybook-classic")).toEqual(Array.from({ length: Math.min(count, 15) }, (_, i) => i + 1));
    for (let n = 1; n <= count; n++) {
      const art = artFor(n)!;
      expect(art).toBeDefined();
      const check = (rel: string) => {
        const abs = path.join(PUB, art.dir, rel);
        expect(fs.existsSync(abs)).toBe(true);
      };
      if (art.title.bg) check(art.title.bg);
      if (art.title.emblem) check(art.title.emblem);
      for (const page of art.pages) {
        check(page.bg);
        for (const a of page.actors) check(a.src);
      }
    }
  });

  test("every animal drawn in a page is declared in that fable's cast and image hashes never carry conflicting cast labels", () => {
    const hashToCast = new Map<string, string>();
    for (let n = 1; n <= mindNestCount(); n++) {
      const art = artFor(n)!;
      const declared = new Set(mindNestCast(n));
      const drawn = new Set<string>();
      const allActors = art.pages.flatMap((p) => p.actors);
      for (const actor of allActors) {
        expect(actor.cast.length).toBeGreaterThan(0);
        for (const id of actor.cast) {
          expect(declared.has(id)).toBe(true);
          drawn.add(id);
        }
        // Actor stays inside 1080x1920 frame
        expect(actor.x).toBeGreaterThanOrEqual(-150);
        expect(actor.x).toBeLessThanOrEqual(FRAME.width + 150);
        expect(actor.y).toBeGreaterThanOrEqual(0);
        expect(actor.y).toBeLessThanOrEqual(FRAME.height + 200);

        const buf = fs.readFileSync(path.join(PUB, art.dir, actor.src));
        const sha = crypto.createHash("sha256").update(buf).digest("hex");
        const key = [...actor.cast].sort().join("+");
        if (hashToCast.has(sha)) {
          expect(hashToCast.get(sha)).toBe(key);
        } else {
          hashToCast.set(sha, key);
        }
      }
      // Every non-butterfly script character appears in at least one page of the fable
      for (const id of declared) {
        if (id === "butterfly") continue;
        expect(drawn.has(id)).toBe(true);
      }
    }
  });

  test("every language has 7 scenes per episode, no subscribe ask, and valid caption chunks", () => {
    for (const lang of MINDNEST_LANGS) {
      const ep = resolve(`mindnest-${lang}`, 1);
      expect(ep.scenes.map((s) => s.kind)).toEqual(["title", "story", "story", "story", "story", "moral", "goodbye"]);
      for (const s of ep.scenes) {
        expect(s.narration.toLowerCase()).not.toContain("subscribe");
        expect(episodeChunks(s.narration, SCRIPT[lang]).length).toBeGreaterThan(0);
      }
    }
  });

  test("bundled OFL fonts and music-box loop exist under public/mindnest-v2", () => {
    expect(fs.existsSync(path.join(PUB, "mindnest-v2/audio/music-box-loop.mp3"))).toBe(true);
    expect(fs.existsSync(path.join(PUB, "mindnest-v2/fonts/m-plus-rounded-1c-jp-800.woff2"))).toBe(true);
    expect(fs.existsSync(path.join(PUB, "mindnest-v2/fonts/noto-sans-kr-800.woff2"))).toBe(true);
    expect(fs.existsSync(path.join(PUB, "mindnest-v2/CREDITS.md"))).toBe(true);
  });
});
