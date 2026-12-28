/**
 * Beat times (seconds from scene start) that mirror `sfx[].atSceneSec` in
 * episodes/what-if-dogs-disappeared-3d.json: keep them in sync. Every other beat follows the narrator's own
 * words through `useSpoken()`, so a new voice take never breaks the picture.
 */
export const CUES = {
  hook: { letGo: 0.2, clank: 2.4 },
  globe: { heartbeat: 0.5 },
  scent: { lock: 0.6 },
  ripple: { thud: 0.8 },
  bond: { riser: 0.3, spark: 3.4 },
} as const;
