/**
 * Exact scene-local timestamps (in seconds) where 3D mechanical beats land.
 * Keep in sync with the `sfx` times in `episodes/molasses-flood-1919-3d.json`.
 */
export const CUES = {
  hook: { impact: 0.05, surge: 3.5 },
  tank: { scaleIn: 2.2, testWater: 9.8 },
  leaks: { dripsStart: 0.4, paintStart: 6.3 },
  rupture: { stress: 0.8, rivetsPop: 2.2, wallSplits: 6.9 },
  wave: { surge: 0.2, firehouseHit: 4.2, railwaySnap: 6.3 },
  aftermath: { chill: 1.0, thicker: 4.6 },
} as const;
