import { buildMindNestEpisode, type EpisodeArt, type MindNestEpisodeProps } from "@winplaybox/style-storybook";
import { mindNestText } from "../content/mindnest/fables";
import { channelById, type MindNestChannelId } from "./channel";

function artForFable(n: number): EpisodeArt | undefined {
  try {
    return require(`../content/mindnest/art/fable-${n}.json`) as EpisodeArt;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "MODULE_NOT_FOUND") return undefined;
    throw error;
  }
}

export function resolve(
  channelId: MindNestChannelId,
  n: number,
  opts: { requireArt?: boolean; art?: EpisodeArt } = { requireArt: true },
): MindNestEpisodeProps {
  const ch = channelById(channelId);
  const art = artForFable(n);
  return buildMindNestEpisode(ch.lang, n, mindNestText(ch.lang, n), ch.storyStyle, art ? { ...opts, art } : opts);
}
