import React from "react";
import { Composition, registerRoot } from "remotion";
import { MASTER_VIDEO } from "@winplaybox/video-core/core";
import {
  EPISODE_FPS,
  episodeDuration,
  MindNestEpisodeV2,
  mindNestEpisodeMetadata,
} from "@winplaybox/style-storybook";
import { resolve } from "./resolve";

const defaultEpisode = resolve("mindnest-hi", 1);

const Root: React.FC = () => (
  <Composition
    id="MindNestEpisodeV2"
    component={MindNestEpisodeV2}
    width={MASTER_VIDEO.width}
    height={MASTER_VIDEO.height}
    fps={EPISODE_FPS}
    durationInFrames={episodeDuration(defaultEpisode, EPISODE_FPS)}
    defaultProps={defaultEpisode}
    calculateMetadata={mindNestEpisodeMetadata}
  />
);

registerRoot(Root);
