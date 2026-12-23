import { useCurrentFrame, useVideoConfig } from 'remotion';
import { clamp01, range } from '../brain3d/Brain3DStage';

export interface SceneProps {
  sceneFrames: number;
}
export function useClock(sceneFrames: number) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return { t: frame / fps, dur: sceneFrames / fps, p: clamp01(frame / Math.max(1, sceneFrames)) };
}
/** Accelerating travel that makes contact exactly at `hit` */
export const slamTo = (t: number, hit: number, lead: number, power = 2.2) => Math.pow(range(t, hit - lead, hit), power);
/** Decaying energy after an impact */
export const ring = (t: number, hit: number, decay = 7) => (t >= hit ? Math.exp(-(t - hit) * decay) : 0);
export const shake = (t: number, hit: number, amp: number) => amp * ring(t, hit, 9) * Math.sin((t - hit) * 62);
