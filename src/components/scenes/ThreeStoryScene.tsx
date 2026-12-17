import React from 'react';
import { ThreeCanvas } from '@remotion/three';
import {
  AbsoluteFill,
  Sequence,
  interpolate,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { ThreeStoryScene as ThreeStorySceneType } from '../../types/episode';
import { OCEAN_3D_SCENES, Ocean3DSceneProps } from '../three/abyss/OceanScenes';

/** Registry of all @remotion/three 3D scene sets (extend with new story worlds here). */
export const THREE_SCENE_REGISTRY: Record<string, React.FC<Ocean3DSceneProps>> = {
  ...OCEAN_3D_SCENES,
};

const Missing3D: React.FC<{ id: string }> = ({ id }) => (
  <AbsoluteFill
    style={{
      background: '#030B0F',
      color: '#22D3EE',
      fontFamily: 'Inter, sans-serif',
      fontSize: 36,
      alignItems: 'center',
      justifyContent: 'center',
    }}
  >
    Unknown 3D scene: {id}
  </AbsoluteFill>
);

/** Renders a single registered 3D scene inside its own WebGL canvas. */
const ThreeLayer: React.FC<{
  animationId: string;
  durationFrames: number;
  variant?: 'a' | 'b';
}> = ({ animationId, durationFrames, variant }) => {
  const frame = useCurrentFrame();
  const { width, height, fps } = useVideoConfig();
  const Scene = THREE_SCENE_REGISTRY[animationId];
  if (!Scene) return <Missing3D id={animationId} />;
  return (
    <ThreeCanvas
      width={width}
      height={height}
      camera={{ fov: 40, near: 0.05, far: 600, position: [0, 4, 12] }}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      style={{ position: 'absolute', inset: 0 }}
    >
      <Scene frame={frame} fps={fps} durationFrames={durationFrames} variant={variant} />
    </ThreeCanvas>
  );
};

/** Subtle cinematic grade on top of the WebGL plate (keeps captions legible). */
const AbyssGrade: React.FC = () => {
  const frame = useCurrentFrame();
  const gx = ((frame * 37) % 160) - 80;
  const gy = ((frame * 53) % 160) - 80;
  return (
    <AbsoluteFill style={{ pointerEvents: 'none' }}>
      <AbsoluteFill
        style={{
          background:
            'linear-gradient(180deg, rgba(1,6,9,0.55) 0%, rgba(1,6,9,0) 16%, rgba(1,6,9,0) 58%, rgba(1,6,9,0.62) 100%)',
        }}
      />
      <AbsoluteFill
        style={{
          inset: -100,
          opacity: 0.05,
          transform: `translate(${gx}px, ${gy}px)`,
          backgroundImage:
            'radial-gradient(rgba(200,240,255,0.5) 1px, transparent 1px), radial-gradient(rgba(200,240,255,0.25) 1px, transparent 1px)',
          backgroundSize: '7px 7px, 11px 11px',
          backgroundPosition: '0 0, 3px 5px',
        }}
      />
    </AbsoluteFill>
  );
};

export const ThreeStoryScene: React.FC<{ scene: ThreeStorySceneType; sceneFrames: number }> = ({
  scene,
  sceneFrames,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const chainId = scene.chainAnimationId;
  const chainStart = chainId
    ? Math.round(sceneFrames * Math.min(0.95, Math.max(0.2, scene.chainAtRatio ?? 0.6)))
    : sceneFrames;
  const overlap = Math.round(fps * 0.8);
  const chainFrom = Math.max(0, chainStart - overlap);
  const chainOpacity = chainId
    ? interpolate(frame, [chainFrom, chainStart], [0, 1], {
        extrapolateLeft: 'clamp',
        extrapolateRight: 'clamp',
      })
    : 0;

  return (
    <AbsoluteFill style={{ backgroundColor: '#030B0F' }}>
      {frame < chainStart ? (
        <Sequence durationInFrames={chainStart} layout="none" name={`3D ${scene.animationId}`}>
          <ThreeLayer animationId={scene.animationId} durationFrames={chainStart} variant={scene.variant} />
        </Sequence>
      ) : null}
      {chainId && frame >= chainFrom ? (
        <Sequence from={chainFrom} durationInFrames={sceneFrames - chainFrom} layout="none" name={`3D ${chainId}`}>
          <AbsoluteFill style={{ opacity: chainOpacity }}>
            <ThreeLayer animationId={chainId} durationFrames={sceneFrames - chainFrom} />
          </AbsoluteFill>
        </Sequence>
      ) : null}
      <AbyssGrade />
    </AbsoluteFill>
  );
};
