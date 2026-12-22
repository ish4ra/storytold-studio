/**
 * Mechanical beat times (seconds from scene start) for the Cofferdam Short.
 * These mirror the `sfx[].atSceneSec` values in episodes/cofferdam-bridge-asmr-3d.json:
 * every impact in the 3D scenes is animated to make contact exactly on these times.
 */
export const CUES = {
  hook: { splash: 0.15 },
  piles: { firstHit: 0.4, interval: 0.3, boxSealed: 4.2 },
  brace: { walersLock: 0.5, strutsSnap: 1.5, pumpStart: 3.0 },
  rebar: { mudBreak: 0.6, matClick: 2.4, cageLock: 3.8 },
  pour: { start: 0.4, floodBack: 4.5 },
  finale: { pilesRelease: 0.5, deckLands: 2.8 },
} as const;
