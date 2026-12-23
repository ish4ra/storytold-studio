/**
 * Mechanical beat times (seconds from scene start) for the Subsea Internet Cables Short.
 * They mirror the `sfx[].atSceneSec` values in episodes/subsea-internet-cables-asmr-3d.json: every lock,
 * bite and flash in the 3D scenes lands exactly on these times. `spoken` marks the moment the narrator
 * names a layer, so its light sweep lands on the word.
 */
export const CUES = {
  hook: { glint: 0.2, release: 1.6 },
  layers: {
    fibers: 0.5,
    gel: 1.8,
    copper: 3.1,
    insulation: 4.4,
    steel: 5.8,
    jacket: 7.05,
    spoken: { gel: 6.85, copper: 7.8, insulation: 9.1, steel: 10.5 },
  },
  ship: { ratchet: 0.4, waterline: 2.6 },
  plow: { shareLocks: 0.4, bites: 2.0, backfill: 3.8 },
  repeater: { handover: 0.8, amplify: 3.2 },
  globe: { ignite: 0.6 },
} as const;
