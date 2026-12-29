import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import ts from "typescript";
import { episodeArtFor, type EpisodeArt } from "@winplaybox/style-storybook";
import { MINDNEST_LANGS, mindNestCount } from "../content/mindnest/fables";

const root = process.cwd();

function option(name: string): string | undefined {
  const index = process.argv.indexOf(name);
  return index < 0 ? undefined : process.argv[index + 1];
}

function fableElements(source: string, label: string): { elements: string[]; insertAt: number } {
  const file = ts.createSourceFile(label, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  let array: ts.ArrayLiteralExpression | undefined;
  for (const statement of file.statements) {
    if (!ts.isVariableStatement(statement)) continue;
    for (const declaration of statement.declarationList.declarations) {
      if (ts.isIdentifier(declaration.name) && declaration.name.text === "FABLES" && declaration.initializer && ts.isArrayLiteralExpression(declaration.initializer)) {
        array = declaration.initializer;
      }
    }
  }
  if (!array) throw new Error(`Could not locate FABLES array in ${label}`);
  return { elements: array.elements.map((element) => source.slice(element.getStart(file), element.getEnd())), insertAt: array.end - 1 };
}

function appendFables(source: string, elements: string[], label: string): string {
  const { insertAt } = fableElements(source, label);
  if (elements.length === 0) return source;
  return `${source.slice(0, insertAt)}${elements.map((element) => `\n  ,${element}`).join("")}\n${source.slice(insertAt)}`;
}

function preserveOldValues(previous: unknown, next: unknown, label: string): void {
  if (Array.isArray(previous)) {
    assert.deepStrictEqual(next, previous, `${label} changed`);
    return;
  }
  if (previous && typeof previous === "object") {
    assert.ok(next && typeof next === "object" && !Array.isArray(next), `${label} was removed or changed type`);
    for (const [key, value] of Object.entries(previous)) {
      assert.ok(Object.hasOwn(next, key), `${label}.${key} was removed`);
      preserveOldValues(value, (next as Record<string, unknown>)[key], `${label}.${key}`);
    }
    return;
  }
  assert.deepStrictEqual(next, previous, `${label} changed`);
}

function localArt(n: number): EpisodeArt | null {
  const file = path.join(root, "content/mindnest/art", `fable-${n}.json`);
  if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, "utf8")) as EpisodeArt;
  return episodeArtFor("storybook-classic", n);
}

async function main(): Promise<void> {
  const ref = option("--ref");
  if (!ref) throw new Error("Usage: npx tsx scripts/sync-from-remotion.ts --ref <remotion sha> [--remotion-dir <path>]");
  const remotionDir = path.resolve(option("--remotion-dir") ?? process.env.REMOTION_DIR ?? path.resolve(root, "../../Remotion"));
  const liveSha = execFileSync("git", ["-C", remotionDir, "rev-parse", "--verify", `${ref}^{commit}`], { encoding: "utf8" }).trim();
  const head = execFileSync("git", ["-C", remotionDir, "rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  const dirty = execFileSync("git", ["-C", remotionDir, "status", "--porcelain", "--untracked-files=no"], { encoding: "utf8" }).trim();
  if (head !== liveSha) throw new Error(`Remotion checkout ${head} does not match requested ref ${liveSha}`);
  if (dirty) throw new Error(`Remotion checkout has tracked changes:\n${dirty}`);

  process.env.MINDNEST_ENGINE = "v2";
  process.env.REPO_VARS = "{}";
  for (const lang of ["HI", "ES", "AR", "DE", "JA", "KO", "FIL", "VI"]) process.env[`START_MINDNEST_${lang}`] = "2026-12-14";

  const liveFables = await import(pathToFileURL(path.join(remotionDir, "content/mindnest/fables.ts")).href);
  const liveArt = await import(pathToFileURL(path.join(remotionDir, "engines/story-visual-v2/src/episode/art.ts")).href);
  const liveCount = liveFables.mindNestCount();
  const previousCount = mindNestCount();
  const localFableFile = path.join(root, "content/mindnest/fables.ts");
  const localCastFile = path.join(root, "content/mindnest/cast.json");
  const localSource = fs.readFileSync(localFableFile, "utf8");
  const liveSource = fs.readFileSync(path.join(remotionDir, "content/mindnest/fables.ts"), "utf8");
  const localElements = fableElements(localSource, localFableFile).elements;
  const liveElements = fableElements(liveSource, "Remotion fables.ts").elements;
  assert.equal(localElements.length, previousCount, "Local FABLES source count does not match mindNestCount()");
  assert.equal(liveElements.length, liveCount, "Remotion FABLES source count does not match mindNestCount()");
  assert.ok(liveCount >= previousCount, `Remotion has ${liveCount} fables, fewer than local ${previousCount}`);

  const liveCastText = fs.readFileSync(path.join(remotionDir, "content/mindnest/cast.json"), "utf8");
  const oldCast = JSON.parse(fs.readFileSync(localCastFile, "utf8")) as unknown;
  const nextCast = JSON.parse(liveCastText) as unknown;
  preserveOldValues(oldCast, nextCast, "cast.json");

  const updatedFables = appendFables(localSource, liveElements.slice(previousCount), localFableFile);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "mindnest-sync-"));
  try {
    const stagedContent = path.join(tmp, "content/mindnest");
    fs.mkdirSync(stagedContent, { recursive: true });
    fs.writeFileSync(path.join(stagedContent, "fables.ts"), updatedFables);
    fs.writeFileSync(path.join(stagedContent, "cast.json"), liveCastText);
    const stagedFables = await import(pathToFileURL(path.join(stagedContent, "fables.ts")).href);
    for (const lang of MINDNEST_LANGS) {
      for (let n = 1; n <= liveCount; n++) {
        assert.deepStrictEqual(stagedFables.mindNestText(lang, n), liveFables.mindNestText(lang, n), `Text mismatch for ${lang} fable ${n}`);
      }
    }

    for (let n = 1; n <= previousCount; n++) {
      const expected = liveArt.episodeArtFor("storybook-classic", n);
      assert.ok(expected, `Remotion has no art for existing fable ${n}`);
      assert.deepStrictEqual(localArt(n), expected, `Art changed for existing fable ${n}`);
    }

    const generatedFixture = path.join(tmp, "remotion-parity.json");
    execFileSync(process.execPath, [path.join(root, "tests/golden/generate.cjs"), "--live", remotionDir, "--out", generatedFixture], {
      cwd: root,
      env: { ...process.env, REMOTION_EXPECTED_SHA: liveSha },
      stdio: "inherit",
    });
    const oldFixture = JSON.parse(fs.readFileSync(path.join(root, "tests/golden/remotion-parity.json"), "utf8"));
    const nextFixture = JSON.parse(fs.readFileSync(generatedFixture, "utf8"));
    for (const [id, previous] of Object.entries(oldFixture.channels as Record<string, { posts: Array<{ n: number }> }>)) {
      const nextPosts = nextFixture.channels[id].posts as Array<{ n: number }>;
      for (const post of previous.posts) {
        assert.deepStrictEqual(nextPosts.find((candidate) => candidate.n === post.n), post, `Parity fixture changed for ${id} fable ${post.n}`);
      }
    }

    const versionsFile = path.join(root, "versions.json");
    const versions = JSON.parse(fs.readFileSync(versionsFile, "utf8")) as Record<string, unknown>;
    versions["remotion-live"] = liveSha;
    const changes = new Map<string, string>([
      [localFableFile, updatedFables],
      [localCastFile, liveCastText],
      [versionsFile, `${JSON.stringify(versions, null, 2)}\n`],
      [path.join(root, "tests/golden/remotion-parity.json"), fs.readFileSync(generatedFixture, "utf8")],
    ]);
    const assets: Array<{ source: string; destination: string }> = [];
    const artFiles = new Map<string, string>();
    for (let n = previousCount + 1; n <= liveCount; n++) {
      const art = liveArt.episodeArtFor("storybook-classic", n) as EpisodeArt | null;
      assert.ok(art, `Remotion has no art for new fable ${n}`);
      const artPath = path.join(root, "content/mindnest/art", `fable-${n}.json`);
      artFiles.set(artPath, `${JSON.stringify(art, null, 2)}\n`);
      const sourceDir = path.join(remotionDir, "public/mindnest-v2/storybook-classic", `fable-${n}`);
      assert.ok(fs.statSync(sourceDir).isDirectory(), `Remotion is missing fable ${n} art assets`);
      assets.push({ source: sourceDir, destination: path.join(root, "public/mindnest-v2/storybook-classic", `fable-${n}`) });
    }
    for (const [file, content] of [...changes, ...artFiles]) {
      if (fs.existsSync(file)) assert.equal(fs.readFileSync(file, "utf8"), content, `${path.relative(root, file)} already exists with different contents`);
    }
    for (const { source, destination } of assets) {
      if (fs.existsSync(destination)) {
        const files = fs.readdirSync(source).sort();
        assert.deepStrictEqual(fs.readdirSync(destination).sort(), files, `${destination} differs from Remotion`);
        for (const file of files) assert.deepStrictEqual(fs.readFileSync(path.join(destination, file)), fs.readFileSync(path.join(source, file)));
      }
    }

    let changed = 0;
    for (const [file, content] of [...changes, ...artFiles]) {
      const current = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : undefined;
      if (current === content) continue;
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, content);
      changed++;
    }
    for (const { source, destination } of assets) {
      if (fs.existsSync(destination)) continue;
      fs.mkdirSync(path.dirname(destination), { recursive: true });
      fs.cpSync(source, destination, { recursive: true });
      changed++;
    }
    console.log(changed ? `Synced ${liveCount - previousCount} new fables from Remotion@${liveSha}` : `No changes from Remotion@${liveSha}`);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
