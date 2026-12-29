import { LANGS, MINDNEST_LANGS, mindNestMeta, type MindNestLang } from "../content/mindnest/fables";

export { LANGS, MINDNEST_LANGS, type MindNestLang };

export type MindNestChannelId = `mindnest-${MindNestLang}`;

export interface MindNestChannelConfig {
  id: MindNestChannelId;
  lang: MindNestLang;
  name: string;
  composition: "MindNestEpisodeV2";
  storyStyle: "storybook-classic";
  startDate: string;
  slots: readonly string[];
  narrated: true;
  fitScenesToVoice: true;
  autoPublish: false;
  disabled: boolean;
  skip?: () => string;
  youtubeTokenSecret: string;
  youtubeClientSecret: string;
  metaSecretPrefix: string;
  pinterestSecretPrefix: string;
  youtubeHandle: string;
}

export const DISABLED_MINDNEST_LANGS = new Set<MindNestLang>(["en", "pt", "fr"]);

const SLOTS: Record<MindNestLang, readonly string[]> = {
  hi: ["17:30"],
  es: ["16:30"],
  ar: ["21:00"],
  de: ["22:30"],
  ja: ["15:30"],
  ko: ["15:45"],
  fil: ["18:15"],
  en: ["05:30"],
  pt: ["03:45"],
  fr: ["21:45"],
  vi: ["17:05"],
};

export const CHANNELS: Record<MindNestChannelId, MindNestChannelConfig> = Object.fromEntries(
  MINDNEST_LANGS.map((lang) => {
    const id: MindNestChannelId = `mindnest-${lang}`;
    const up = lang.toUpperCase();
    const disabled = DISABLED_MINDNEST_LANGS.has(lang);
    const cfg: MindNestChannelConfig = {
      id,
      lang,
      name: `MindNest Tales · ${LANGS[lang].name}`,
      composition: "MindNestEpisodeV2",
      storyStyle: "storybook-classic",
      startDate: disabled ? "2099-01-01" : "2026-12-14",
      slots: SLOTS[lang],
      narrated: true,
      fitScenesToVoice: true,
      autoPublish: false,
      disabled,
      ...(disabled ? { skip: () => `${lang} disabled by owner` } : {}),
      youtubeTokenSecret: `YT_TOKEN_MINDNEST_${up}`,
      youtubeClientSecret: `YT_TOKEN_MINDNEST_${up}_CLIENT`,
      metaSecretPrefix: `META_MINDNEST_${up}`,
      pinterestSecretPrefix: `PINTEREST_MINDNEST_${up}`,
      youtubeHandle: LANGS[lang].handle,
    };
    return [id, cfg];
  }),
) as Record<MindNestChannelId, MindNestChannelConfig>;

export const CHANNEL_IDS: readonly MindNestChannelId[] = MINDNEST_LANGS.map((lang) => `mindnest-${lang}` as MindNestChannelId);
export const ENABLED_CHANNEL_IDS: readonly MindNestChannelId[] = CHANNEL_IDS.filter((id) => !CHANNELS[id].disabled);

export function channelById(id: string): MindNestChannelConfig {
  const ch = (CHANNELS as Record<string, MindNestChannelConfig>)[id];
  if (!ch) throw new Error(`Unknown MindNest channel "${id}" (valid: ${CHANNEL_IDS.join(", ")})`);
  return ch;
}

export interface PostMeta {
  title: string;
  description: string;
  tags: string[];
  caption: string;
  language: string;
  categoryId: string;
  madeForKids: boolean;
}

export function meta(channelId: MindNestChannelId, n: number): PostMeta {
  return mindNestMeta(channelById(channelId).lang, n);
}
