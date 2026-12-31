/**
 * Beat times (seconds from scene start) that mirror `sfx[].atSceneSec` in episodes/why-years-feel-faster-3d.json: keep them in
 * sync. Every other beat follows the narrator's own words through `useSpoken()`.
 */
export const CUES = {
  hook: { click: 0.15, tap: 2.4 },
  mind: { ratchet: 0.4, click: 3.0 },
  paths: { tap: 0.5, click: 2.8 },
  day: { ratchet: 0.5, thud: 4.2 },
  bloom: { tap: 0.6 },
} as const;
