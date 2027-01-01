/**
 * Beat times (seconds from scene start) that mirror `sfx[].atSceneSec` in episodes/demon-core-1946-3d.json: keep them in sync.
 * The slip ("slipped"), the flip ("flipped") and the closing thud ("Slotin") are pinned to the narrator through `atWord` in the
 * episode and `useSpoken()` in the scenes; the numbers here are only their fallbacks.
 */
export const CUES = {
  hook: { clank: 0.15, click: 2.2 },
  gap: { tap: 0.5 },
  slip: { riser: 0.2, slipped: 6.1 },
  flash: { boom: 0.15, flipped: 6.44 },
  map: { click: 0.5, thud: 6.85 },
} as const;
