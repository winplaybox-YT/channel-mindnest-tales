import type { PostMeta } from "./channel";

export interface VideoProbe {
  width: number;
  height: number;
  fps: number;
  duration: number;
  hasAudio: boolean;
  bytes: number;
}

export function qaMeta(m: PostMeta): string[] {
  const err: string[] = [];
  if (!m.title.trim()) err.push("empty title");
  if (m.title.length > 100) err.push(`title too long (${m.title.length} > 100)`);
  if (!m.description.trim()) err.push("empty description");
  if (!m.tags.length) err.push("no tags");
  if (m.tags.join(",").length > 500) err.push("tags exceed 500 chars");
  if (!m.caption.trim()) err.push("empty caption");
  return err;
}

export function qaVideo(p: VideoProbe, expectedSeconds: number): string[] {
  const err: string[] = [];
  if (p.width !== 1080 || p.height !== 1920) err.push(`size ${p.width}x${p.height} !== 1080x1920`);
  if (Math.abs(p.fps - 30) > 0.1) err.push(`fps ${p.fps} !== 30`);
  if (Math.abs(p.duration - expectedSeconds) > 0.5) {
    err.push(`duration ${p.duration.toFixed(2)}s !== ${expectedSeconds.toFixed(2)}s`);
  }
  if (p.duration > 60) err.push(`duration ${p.duration.toFixed(2)}s > 60s Shorts cap`);
  if (!p.hasAudio) err.push("no audio stream");
  if (p.bytes < 100_000) err.push(`file too small (${p.bytes} B)`);
  return err;
}
