import React from 'react';
import { Composition, Still } from 'remotion';
import { StoryToldVideo } from './StoryToldVideo';
import { ThumbnailStill, ThumbnailStillProps } from './components/ThumbnailStill';
import { FischerAuraEdit } from './components/edit/FischerAuraEdit';
import { FischerPosterThumb, FischerPosterThumbProps } from './components/edit/FischerPosterThumb';
import { TriestePosterThumb, TriestePosterThumbProps } from './components/animations/trieste/TriestePosterThumb';
import { BrainPosterThumb, BrainPosterThumbProps } from './components/animations/brain3d/BrainPosterThumb';
import {
  SleepParalysisPosterThumb,
  SleepParalysisPosterThumbProps,
} from './components/animations/sleep3d/SleepParalysisPosterThumb';
import { CofferdamThumb, CofferdamThumbProps } from './components/animations/cofferdam3d';
import { SubseaCablesThumb, SubseaCablesThumbProps } from './components/animations/cable3d';
import { RecordedVoiceThumb, RecordedVoiceThumbProps } from './components/animations/voice3d';
import { HalfBrainThumb, HalfBrainThumbProps } from './components/animations/halfbrain3d';
import { ChristmasTruceThumb, ChristmasTruceThumbProps } from './components/animations/truce3d';
import { BankVaultThumb, BankVaultThumbProps } from './components/animations/vault3d';
import { DogsDisappearThumb } from './components/animations/dogs3d';
import type { DogsDisappearThumbProps } from './components/animations/dogs3d';
import { BrainEatsItselfThumb } from './components/animations/sleepeat3d';
import { TimeFasterThumb, TimeFasterThumbProps } from './components/animations/time3d';
import { DemonCoreThumb, DemonCoreThumbProps } from './components/animations/demon3d';
import type { BrainEatsItselfThumbProps } from './components/animations/sleepeat3d';
import { LakeNyosThumb, LakeNyosThumbProps } from './components/animations/nyos3d/NyosThumb';
import { LakeNyosDocThumb } from './components/animations/nyos3d/NyosDocThumb';
import { LakeNyosDocCover } from './components/animations/nyos3d/NyosDocCover';
import { EpisodeConfig } from './types/episode';
import activeEpisodeRaw from './data/active-episode.json';
import fischerManifestRaw from './data/fischer-aura-manifest.json';

const activeEpisode = activeEpisodeRaw as unknown as EpisodeConfig;
const fps = activeEpisode.fps || 30;
const durationInFrames = Math.max(
  fps * 5,
  Math.ceil((activeEpisode.totalDurationSec || 30) * fps)
);
const fischerFrames = Math.ceil(((fischerManifestRaw as { totalDurationSec?: number }).totalDurationSec || 58) * 30);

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
      <Composition
        id="StoryTold-Fischer-Edit"
        component={FischerAuraEdit}
        durationInFrames={fischerFrames}
        fps={30}
        width={1080}
        height={1920}
        defaultProps={{ noMusic: false, branded: true }}
      />
      <Composition
        id="StoryTold-Fischer-Edit-Personal"
        component={FischerAuraEdit}
        durationInFrames={fischerFrames}
        fps={30}
        width={1080}
        height={1920}
        defaultProps={{ noMusic: false, branded: false }}
      />
      <Still
        id="StoryTold-Thumb-Fischer-Vertical"
        component={FischerPosterThumb}
        width={1080}
        height={1920}
        defaultProps={{ branded: true } satisfies FischerPosterThumbProps}
      />
      <Still
        id="StoryTold-Thumb-Fischer-Landscape"
        component={ThumbnailStill}
        width={1920}
        height={1080}
        defaultProps={
          {
            imageSrc: 'archival/fischer/05-archive-a.jpg',
            topTag: '1972 • GAME 6',
            headlineTop: '1 MAN VS.',
            headlineAccent: 'AN EMPIRE',
            subline: 'BOBBY FISCHER • 1. c4!!',
            calloutX: 60,
            calloutY: 40,
            calloutRadius: 126,
            calloutLabel: 'THE GREATEST MATCH',
            sourceCredit: 'STORYTOLD ARCHIVE EDIT',
          } satisfies ThumbnailStillProps
        }
      />
      <Still
        id="StoryTold-Thumb-Fischer-Personal"
        component={ThumbnailStill}
        width={1080}
        height={1920}
        defaultProps={
          {
            imageSrc: 'archival/fischer/05-archive-a.jpg',
            topTag: 'REYKJAVIK • 1972',
            headlineTop: '1 MAN VS.',
            headlineAccent: 'AN EMPIRE',
            subline: 'BOBBY FISCHER • GAME 6',
            calloutX: 59,
            calloutY: 45,
            calloutRadius: 118,
            calloutLabel: 'EVEN THE KING APPLAUDED',
            hideBrand: true,
          } satisfies ThumbnailStillProps
        }
      />
      <Still
        id="StoryTold-Thumb-Trieste-Vertical"
        component={TriestePosterThumb}
        width={1080}
        height={1920}
        defaultProps={{ branded: true } satisfies TriestePosterThumbProps}
      />
      <Still
        id="StoryTold-Thumb-Trieste-Personal"
        component={TriestePosterThumb}
        width={1080}
        height={1920}
        defaultProps={{ branded: false } satisfies TriestePosterThumbProps}
      />
      <Still
        id="StoryTold-Thumb-Brain-Vertical"
        component={BrainPosterThumb}
        width={1080}
        height={1920}
        defaultProps={{ branded: true } satisfies BrainPosterThumbProps}
      />
      <Still
        id="StoryTold-Thumb-Brain-Landscape"
        component={BrainPosterThumb}
        width={1280}
        height={720}
        defaultProps={{ branded: true } satisfies BrainPosterThumbProps}
      />
      <Still
        id="StoryTold-Thumb-SleepParalysis-YT"
        component={SleepParalysisPosterThumb}
        width={1080}
        height={1920}
        defaultProps={{ variant: 'yt', branded: true } satisfies SleepParalysisPosterThumbProps}
      />
      <Still
        id="StoryTold-Thumb-SleepParalysis-TikTok"
        component={SleepParalysisPosterThumb}
        width={1080}
        height={1920}
        defaultProps={{ variant: 'tiktok', branded: false } satisfies SleepParalysisPosterThumbProps}
      />
      <Still
        id="StoryTold-Thumb-Cofferdam-YT"
        component={CofferdamThumb}
        width={1080}
        height={1920}
        defaultProps={{ variant: 'yt' } satisfies CofferdamThumbProps}
      />
      <Still
        id="StoryTold-Thumb-Cofferdam-TikTok"
        component={CofferdamThumb}
        width={1080}
        height={1920}
        defaultProps={{ variant: 'tiktok' } satisfies CofferdamThumbProps}
      />
      <Still
        id="StoryTold-Thumb-HalfBrain-YT"
        component={HalfBrainThumb}
        width={1080}
        height={1920}
        defaultProps={{ variant: 'yt' } satisfies HalfBrainThumbProps}
      />
      <Still
        id="StoryTold-Thumb-HalfBrain-TikTok"
        component={HalfBrainThumb}
        width={1080}
        height={1920}
        defaultProps={{ variant: 'tiktok' } satisfies HalfBrainThumbProps}
      />
      <Still
        id="StoryTold-Thumb-SubseaCables-YT"
        component={SubseaCablesThumb}
        width={1080}
        height={1920}
        defaultProps={{ variant: 'yt' } satisfies SubseaCablesThumbProps}
      />
      <Still
        id="StoryTold-Thumb-SubseaCables-TikTok"
        component={SubseaCablesThumb}
        width={1080}
        height={1920}
        defaultProps={{ variant: 'tiktok' } satisfies SubseaCablesThumbProps}
      />
      <Still
        id="StoryTold-Thumb-RecordedVoice-YT"
        component={RecordedVoiceThumb}
        width={1080}
        height={1920}
        defaultProps={{ variant: 'yt' } satisfies RecordedVoiceThumbProps}
      />
      <Still
        id="StoryTold-Thumb-RecordedVoice-TikTok"
        component={RecordedVoiceThumb}
        width={1080}
        height={1920}
        defaultProps={{ variant: 'tiktok' } satisfies RecordedVoiceThumbProps}
      />
      <Still
        id="StoryTold-Thumb-ChristmasTruce-YT"
        component={ChristmasTruceThumb}
        width={1080}
        height={1920}
        defaultProps={{ variant: 'yt' } satisfies ChristmasTruceThumbProps}
      />
      <Still
        id="StoryTold-Thumb-ChristmasTruce-TikTok"
        component={ChristmasTruceThumb}
        width={1080}
        height={1920}
        defaultProps={{ variant: 'tiktok' } satisfies ChristmasTruceThumbProps}
      />
      <Still
        id="StoryTold-Thumb-BankVault-YT"
        component={BankVaultThumb}
        width={1080}
        height={1920}
        defaultProps={{ variant: 'yt' } satisfies BankVaultThumbProps}
      />
      <Still
        id="StoryTold-Thumb-BankVault-TikTok"
        component={BankVaultThumb}
        width={1080}
        height={1920}
        defaultProps={{ variant: 'tiktok' } satisfies BankVaultThumbProps}
      />
      <Still
        id="StoryTold-Thumb-LakeNyos-YT"
        component={LakeNyosThumb}
        width={1080}
        height={1920}
        defaultProps={{ variant: 'yt' } satisfies LakeNyosThumbProps}
      />
      <Still
        id="StoryTold-Thumb-LakeNyos-TikTok"
        component={LakeNyosThumb}
        width={1080}
        height={1920}
        defaultProps={{ variant: 'tiktok' } satisfies LakeNyosThumbProps}
      />
      <Still
        id="StoryTold-Thumb-DogsDisappear-YT"
        component={DogsDisappearThumb}
        width={1080}
        height={1920}
        defaultProps={{ variant: 'yt' } satisfies DogsDisappearThumbProps}
      />
      <Still
        id="StoryTold-Thumb-DogsDisappear-TikTok"
        component={DogsDisappearThumb}
        width={1080}
        height={1920}
        defaultProps={{ variant: 'tiktok' } satisfies DogsDisappearThumbProps}
      />
      <Still
        id="StoryTold-Thumb-BrainEatsItself-YT"
        component={BrainEatsItselfThumb}
        width={1080}
        height={1920}
        defaultProps={{ variant: 'yt' } satisfies BrainEatsItselfThumbProps}
      />
      <Still
        id="StoryTold-Thumb-BrainEatsItself-TikTok"
        component={BrainEatsItselfThumb}
        width={1080}
        height={1920}
        defaultProps={{ variant: 'tiktok' } satisfies BrainEatsItselfThumbProps}
      />
      <Still
        id="StoryTold-Thumb-TimeFaster-YT"
        component={TimeFasterThumb}
        width={1080}
        height={1920}
        defaultProps={{ variant: 'yt' } satisfies TimeFasterThumbProps}
      />
      <Still
        id="StoryTold-Thumb-TimeFaster-TikTok"
        component={TimeFasterThumb}
        width={1080}
        height={1920}
        defaultProps={{ variant: 'tiktok' } satisfies TimeFasterThumbProps}
      />
      <Still
        id="StoryTold-Thumb-DemonCore-YT"
        component={DemonCoreThumb}
        width={1080}
        height={1920}
        defaultProps={{ variant: 'yt' } satisfies DemonCoreThumbProps}
      />
      <Still
        id="StoryTold-Thumb-DemonCore-TikTok"
        component={DemonCoreThumb}
        width={1080}
        height={1920}
        defaultProps={{ variant: 'tiktok' } satisfies DemonCoreThumbProps}
      />
      <Still id="StoryTold-Thumb-LakeNyos-Doc-16x9" component={LakeNyosDocThumb} width={1920} height={1080} />
      <Still id="StoryTold-Thumb-LakeNyos-Doc-Cover" component={LakeNyosDocCover} width={1920} height={1080} />
    </>
  );
};
