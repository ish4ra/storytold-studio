import React from 'react';
import { AbsoluteFill } from 'remotion';
import { AnimatedStoryScene as AnimatedStorySceneData } from '../../types/episode';
import {
  ApolloCruiseAnim,
  ApolloExplosionAnim,
  ApolloLifeboatAnim,
  ApolloLiftoffAnim,
} from '../animations/apollo13/ApolloActOne';
import {
  ApolloCo2FilterAnim,
  ApolloMoonSlingshotAnim,
  ApolloReentryAnim,
  ApolloSplashdownAnim,
} from '../animations/apollo13/ApolloActTwo';
import {
  JulianeFallAnim,
  JulianeGasolineAnim,
  JulianeJungleAnim,
  JulianeLightningAnim,
  JulianeRescueAnim,
  JulianeRiverAnim,
  JulianeWreckageAnim,
} from '../animations/juliane/JulianeScenes';
import {
  AlohaBlowoutAnim,
  AlohaFloorBeamsAnim,
  AlohaLansingCockpitAnim,
  AlohaRouteCyclesAnim,
} from '../animations/aloha243/AlohaScenes';
import {
  TriesteSeabedGlowAnim,
  TriesteTrenchScaleAnim,
  TriesteWindowCrackAnim,
} from '../animations/trieste/TriesteScenes';
import {
  Brain3DEegCapture,
  Brain3DFinalQuestion,
  Brain3DGammaSurge,
  Brain3DHeartStop,
  Brain3DHookIgnition,
  Brain3DMemoryEcho,
} from '../animations/brain3d';
import {
  Sleep3DGlitchAwake,
  Sleep3DHookAwakening,
  Sleep3DParalysisSwitch,
  Sleep3DReleaseEnding,
  Sleep3DRemDreams,
  Sleep3DShadowAmygdala,
} from '../animations/sleep3d';
import {
  Cofferdam3DBracingPump,
  Cofferdam3DConcretePour,
  Cofferdam3DExcavateRebar,
  Cofferdam3DExtractionReveal,
  Cofferdam3DHookCutaway,
  Cofferdam3DSheetPiles,
} from '../animations/cofferdam3d';
import {
  HalfBrainCaltechScan,
  HalfBrainGoldenRewire,
  HalfBrainHookSplit,
  HalfBrainSeizureCalm,
  HalfBrainStrongerCompare,
  HalfBrainWonderEnding,
} from '../animations/halfbrain3d';
import {
  Cable3DAbyssRepeater,
  Cable3DGlobalWeb,
  Cable3DHookLight,
  Cable3DLayersAsmr,
  Cable3DSeaplowTrench,
  Cable3DShipSpool,
} from '../animations/cable3d';
import {
  Voice3DAirConduction,
  Voice3DBassBoost,
  Voice3DBoneConduction,
  Voice3DHookWaveform,
  Voice3DRecordingStrip,
} from '../animations/voice3d';
import {
  Truce3DCandlesFade,
  Truce3DCarolsSnow,
  Truce3DFootballGifts,
  Truce3DHookCandles,
  Truce3DNoMansLand,
} from '../animations/truce3d';
import {
  Vault3DGlassRelocker,
  Vault3DHookShatter,
  Vault3DLockingBolts,
  Vault3DSealedForever,
  Vault3DTripleTimelock,
} from '../animations/vault3d';
import * as Dogs from '../animations/dogs3d';
import * as SleepEat from '../animations/sleepeat3d';
import * as Time from '../animations/time3d';
import * as Demon from '../animations/demon3d';
import * as NyosDoc from '../animations/nyos3d/doc';
import {
  Nyos3DBloodRedLake,
  Nyos3DDegassingFountains,
  Nyos3DHookSilence,
  Nyos3DInvisibleRiver,
  Nyos3DLimnicEruption,
  Nyos3DSodaPressure,
  Nyos3DUnmarkedMystery,
} from '../animations/nyos3d';
import { useStoryTheme } from '../../theme';
import { useHud } from '../../hud';
import { SceneHeadline } from '../hud/SceneHeadline';

export interface AnimatedSceneProps {
  sceneFrames: number;
}

const ANIMATION_REGISTRY: Record<string, React.FC<AnimatedSceneProps>> = {
  'apollo13-liftoff': ApolloLiftoffAnim,
  'apollo13-cruise': ApolloCruiseAnim,
  'apollo13-explosion': ApolloExplosionAnim,
  'apollo13-lifeboat': ApolloLifeboatAnim,
  'apollo13-co2-filter': ApolloCo2FilterAnim,
  'apollo13-moon-slingshot': ApolloMoonSlingshotAnim,
  'apollo13-reentry': ApolloReentryAnim,
  'apollo13-splashdown': ApolloSplashdownAnim,
  'juliane-lightning': JulianeLightningAnim,
  'juliane-fall': JulianeFallAnim,
  'juliane-wreckage': JulianeWreckageAnim,
  'juliane-jungle': JulianeJungleAnim,
  'juliane-river': JulianeRiverAnim,
  'juliane-gasoline': JulianeGasolineAnim,
  'juliane-rescue': JulianeRescueAnim,
  'aloha-route-cycles': AlohaRouteCyclesAnim,
  'aloha-blowout': AlohaBlowoutAnim,
  'aloha-lansing-cockpit': AlohaLansingCockpitAnim,
  'aloha-floor-beams': AlohaFloorBeamsAnim,
  'trieste-trench-scale': TriesteTrenchScaleAnim,
  'trieste-window-crack': TriesteWindowCrackAnim,
  'trieste-seabed-glow': TriesteSeabedGlowAnim,
  // Pure @remotion/three cinematic scenes (WebGL — render with --gl=angle / swangle)
  'brain3d-hook-ignition': Brain3DHookIgnition,
  'brain3d-eeg-capture': Brain3DEegCapture,
  'brain3d-heart-stop': Brain3DHeartStop,
  'brain3d-gamma-surge': Brain3DGammaSurge,
  'brain3d-memory-echo': Brain3DMemoryEcho,
  'brain3d-final-question': Brain3DFinalQuestion,
  // Sleep Paralysis — pure @remotion/three midnight neuroscience thriller scenes
  'sleep3d-hook-awakening': Sleep3DHookAwakening,
  'sleep3d-rem-dreams': Sleep3DRemDreams,
  'sleep3d-paralysis-switch': Sleep3DParalysisSwitch,
  'sleep3d-glitch-awake': Sleep3DGlitchAwake,
  'sleep3d-shadow-amygdala': Sleep3DShadowAmygdala,
  'sleep3d-release-ending': Sleep3DReleaseEnding,
  // Cofferdam construction — pure @remotion/three engineering ASMR cutaway scenes
  'cofferdam3d-hook-cutaway': Cofferdam3DHookCutaway,
  'cofferdam3d-sheet-piles': Cofferdam3DSheetPiles,
  'cofferdam3d-bracing-pump': Cofferdam3DBracingPump,
  'cofferdam3d-excavate-rebar': Cofferdam3DExcavateRebar,
  'cofferdam3d-concrete-pour': Cofferdam3DConcretePour,
  'cofferdam3d-extraction-reveal': Cofferdam3DExtractionReveal,
  // Half a Brain (Caltech 2019): pure @remotion/three liquid-gold & ivory medical-art scenes
  'halfbrain3d-hook-split': HalfBrainHookSplit,
  'halfbrain3d-seizure-calm': HalfBrainSeizureCalm,
  'halfbrain3d-caltech-scan': HalfBrainCaltechScan,
  'halfbrain3d-golden-rewire': HalfBrainGoldenRewire,
  'halfbrain3d-stronger-compare': HalfBrainStrongerCompare,
  'halfbrain3d-wonder-ending': HalfBrainWonderEnding,
  // Subsea internet cables: pure @remotion/three deep-sea industrial cutaway scenes
  'cable3d-hook-light': Cable3DHookLight,
  'cable3d-layers-asmr': Cable3DLayersAsmr,
  'cable3d-ship-spool': Cable3DShipSpool,
  'cable3d-seaplow-trench': Cable3DSeaplowTrench,
  'cable3d-abyss-repeater': Cable3DAbyssRepeater,
  'cable3d-global-web': Cable3DGlobalWeb,
  // Recorded voice: pure @remotion/three dark acoustic studio & translucent anatomy scenes
  'voice3d-hook-waveform': Voice3DHookWaveform,
  'voice3d-air-conduction': Voice3DAirConduction,
  'voice3d-bone-conduction': Voice3DBoneConduction,
  'voice3d-bass-boost': Voice3DBassBoost,
  'voice3d-recording-strip': Voice3DRecordingStrip,
  // Christmas Truce 1914: pure @remotion/three midnight snow & candlelight scenes
  'truce3d-hook-candles': Truce3DHookCandles,
  'truce3d-carols-snow': Truce3DCarolsSnow,
  'truce3d-no-mans-land': Truce3DNoMansLand,
  'truce3d-football-gifts': Truce3DFootballGifts,
  'truce3d-candles-fade': Truce3DCandlesFade,
  // Bank vault glass relocker: pure @remotion/three brushed titanium & emerald glass scenes
  'vault3d-hook-shatter': Vault3DHookShatter,
  'vault3d-locking-bolts': Vault3DLockingBolts,
  'vault3d-triple-timelock': Vault3DTripleTimelock,
  'vault3d-glass-relocker': Vault3DGlassRelocker,
  'vault3d-sealed-forever': Vault3DSealedForever,
  // Lake Nyos 1986: pure @remotion/three stepped topographic relief & volcanic section scenes
  'nyos3d-hook-silence': Nyos3DHookSilence,
  'nyos3d-unmarked-mystery': Nyos3DUnmarkedMystery,
  'nyos3d-blood-red-lake': Nyos3DBloodRedLake,
  'nyos3d-soda-pressure': Nyos3DSodaPressure,
  'nyos3d-limnic-eruption': Nyos3DLimnicEruption,
  'nyos3d-invisible-river': Nyos3DInvisibleRiver,
  'nyos3d-degassing-fountains': Nyos3DDegassingFountains,
  // Every dog disappears: pure @remotion/three golden light sculptures in a twilight room
  'dogs3d-hook-collar': Dogs.Dogs3DHookCollar,
  'dogs3d-global-dots': Dogs.Dogs3DGlobalDots,
  'dogs3d-scent-lifeline': Dogs.Dogs3DScentLifeline,
  'dogs3d-ecosystem-ripple': Dogs.Dogs3DEcosystemRipple,
  'dogs3d-oxytocin-bridge': Dogs.Dogs3DOxytocinBridge,
  'dogs3d-empty-doorway': Dogs.Dogs3DEmptyDoorway,
  // Brain eats itself without sleep: pure @remotion/three bright bio studio macro scenes
  'sleepeat3d-hook-bite': SleepEat.SleepEat3DHookBite,
  'sleepeat3d-rested-6pct': SleepEat.SleepEat3DRested,
  'sleepeat3d-overdrive-13pct': SleepEat.SleepEat3DOverdrive,
  'sleepeat3d-microglia-alarm': SleepEat.SleepEat3DMicroglia,
  'sleepeat3d-wake-question': SleepEat.SleepEat3DWakeQuestion,
  // Why years feel faster: pure @remotion/three sunlit horology and crystal scenes
  'time3d-hook-frames': Time.Time3DHookFrames,
  'time3d-clock-vs-mind': Time.Time3DClockVsMind,
  'time3d-young-vs-old-paths': Time.Time3DYoungVsOldPaths,
  'time3d-24h-compression': Time.Time3D24hCompression,
  'time3d-novelty-bloom': Time.Time3DNoveltyBloom,
  // Demon Core 1946: pure @remotion/three floodlit metal lab scenes
  'demon3d-hook-screwdriver': Demon.Demon3DHookScrewdriver,
  'demon3d-critical-gap': Demon.Demon3DCriticalGap,
  'demon3d-the-slip': Demon.Demon3DTheSlip,
  'demon3d-blue-flash': Demon.Demon3DBlueFlash,
  'demon3d-chalk-map': Demon.Demon3DChalkMap,
  // Lake Nyos long-form documentary
  'nyos3d-doc-subum-dawn': NyosDoc.DocSubumDawn,
  'nyos3d-doc-hut-night': NyosDoc.DocHutNight,
  'nyos3d-doc-village-morning': NyosDoc.DocVillageMorning,
  'nyos3d-doc-silent-valley': NyosDoc.DocSilentValley,
  'nyos3d-doc-monoun-fog': NyosDoc.DocMonounFog,
  'nyos3d-doc-monoun-truck': NyosDoc.DocMonounTruck,
  'nyos3d-doc-monoun-rings': NyosDoc.DocMonounRings,
  'nyos3d-doc-bottle': NyosDoc.DocBottle,
  'nyos3d-doc-two-lakes': NyosDoc.DocTwoLakes,
  'nyos3d-doc-nyos-calm': NyosDoc.DocNyosCalm,
  'nyos3d-doc-eruption': NyosDoc.DocEruption,
  'nyos3d-doc-gas-river': NyosDoc.DocGasRiver,
  'nyos3d-doc-villages': NyosDoc.DocVillages,
  'nyos3d-doc-untouched': NyosDoc.DocUntouched,
  'nyos3d-doc-red-arrival': NyosDoc.DocRedArrival,
  'nyos3d-doc-red-iron': NyosDoc.DocRedIron,
  'nyos3d-doc-seep': NyosDoc.DocSeep,
  'nyos3d-doc-pressure': NyosDoc.DocPressure,
  'nyos3d-doc-trigger': NyosDoc.DocTrigger,
  'nyos3d-doc-refill': NyosDoc.DocRefill,
  'nyos3d-doc-pipe': NyosDoc.DocPipe,
  'nyos3d-doc-fountains': NyosDoc.DocFountains,
  'nyos3d-doc-third-lake': NyosDoc.DocThirdLake,
  'nyos3d-kivu-scale': NyosDoc.NyosKivuScale,
  'nyos3d-kivu-gas': NyosDoc.NyosKivuGas,
  'nyos3d-kivu-risk': NyosDoc.NyosKivuRisk,
  'nyos3d-kivu-watt': NyosDoc.NyosKivuWatt,
  'nyos3d-doc-closing-road': NyosDoc.DocClosingRoad,
  'nyos3d-doc-closing-lake': NyosDoc.DocClosingLake,
};

export const AnimatedStoryScene: React.FC<{
  scene: AnimatedStorySceneData;
  sceneFrames: number;
}> = ({ scene, sceneFrames }) => {
  const theme = useStoryTheme();
  const hud = useHud();
  const AnimComponent = ANIMATION_REGISTRY[scene.animationId];

  if (!AnimComponent) {
    return (
      <AbsoluteFill
        style={{
          backgroundColor: theme.bg,
          alignItems: 'center',
          justifyContent: 'center',
          color: theme.textPrimary,
          fontFamily: theme.fontMono,
        }}
      >
        Unknown animationId: {scene.animationId}
      </AbsoluteFill>
    );
  }

  // Legacy tactical-hud keeps the v3 look (animations carry their own labels).
  if (hud.id === 'tactical-hud') {
    return <AnimComponent sceneFrames={sceneFrames} />;
  }

  return (
    <AbsoluteFill>
      <AnimComponent sceneFrames={sceneFrames} />
      <SceneHeadline
        kicker={scene.locationTag ?? scene.eyebrow ?? scene.badge}
        stageLabel={scene.locationTag}
        brightStage={scene.animationId.startsWith('demon3d-')}
        survey={scene.animationId.startsWith('nyos3d-') ? '6.44° N  10.30° E  •  ELEV 1,091 M' : undefined}
        title={scene.headline}
        subtitle={scene.captionNote}
      />
    </AbsoluteFill>
  );
};
