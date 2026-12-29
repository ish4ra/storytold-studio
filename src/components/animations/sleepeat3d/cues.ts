/**
 * Beat times (seconds from scene start) that mirror `sfx[].atSceneSec` in episodes/brain-eats-itself-sleep-3d.json: keep
 * them in sync. Every other beat follows the narrator's own words through `useSpoken()`.
 */
export const CUES = {
  hook: { lunge: 0.2, tear: 1.6 },
  rested: { tap: 0.6 },
  overdrive: { day1: 0.5, land: 4.2, tear: 6.4 },
  microglia: { heartbeat: 0.4, riser: 2.6 },
  wake: { tap: 0.5 },
} as const;
