import { buildMindNestEpisode, type MindNestEpisodeProps } from "@winplaybox/style-storybook";
import { mindNestText } from "../content/mindnest/fables";
import { channelById, type MindNestChannelId } from "./channel";

export function resolve(channelId: MindNestChannelId, n: number, opts: { requireArt?: boolean } = { requireArt: true }): MindNestEpisodeProps {
  const ch = channelById(channelId);
  return buildMindNestEpisode(ch.lang, n, mindNestText(ch.lang, n), ch.storyStyle, opts);
}
