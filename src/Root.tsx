import React from 'react';
import { Composition, Still } from 'remotion';
import { StoryToldVideo } from './StoryToldVideo';
import { ThumbnailStill, ThumbnailStillProps } from './components/ThumbnailStill';
import { EpisodeConfig } from './types/episode';
import activeEpisodeRaw from './data/active-episode.json';

const activeEpisode = activeEpisodeRaw as unknown as EpisodeConfig;
const fps = activeEpisode.fps || 30;
const durationInFrames = Math.max(
  fps * 5,
  Math.ceil((activeEpisode.totalDurationSec || 30) * fps)
);

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="StoryTold-Vertical"
        component={StoryToldVideo}
        durationInFrames={durationInFrames}
        fps={fps}
        width={1080}
        height={1920}
        defaultProps={{ episode: activeEpisode }}
      />
      <Composition
        id="StoryTold-Landscape"
        component={StoryToldVideo}
        durationInFrames={durationInFrames}
        fps={fps}
        width={1920}
        height={1080}
        defaultProps={{ episode: activeEpisode }}
      />
      <Still
        id="StoryTold-Thumb-Vertical"
        component={ThumbnailStill}
        width={1080}
        height={1920}
        defaultProps={
          {
            imageSrc: 'archival/aloha243/fuselage-left.jpg',
            topTag: 'REAL PHOTO • APRIL 28, 1988',
            headlineTop: 'NO ROOF',
            headlineAccent: 'AT 24,000 FT',
            subline: 'ALOHA FLIGHT 243 • 94 SURVIVED',
            calloutX: 48,
            calloutY: 46,
            calloutRadius: 112,
            calloutLabel: '18 FT ROOF GONE',
            sourceCredit: 'NTSB / PUBLIC DOMAIN',
          } satisfies ThumbnailStillProps
        }
      />
      <Still
        id="StoryTold-Thumb-Landscape"
        component={ThumbnailStill}
        width={1920}
        height={1080}
        defaultProps={
          {
            imageSrc: 'archival/aloha243/fuselage-left.jpg',
            topTag: 'REAL PHOTO • 1988',
            headlineTop: 'NO ROOF',
            headlineAccent: 'AT 24,000 FT',
            subline: '94 OF 95 SURVIVED',
            calloutX: 52,
            calloutY: 42,
            calloutRadius: 130,
            calloutLabel: 'YES — THIS LANDED',
            sourceCredit: 'NTSB / PUBLIC DOMAIN',
          } satisfies ThumbnailStillProps
        }
      />
    </>
  );
};
