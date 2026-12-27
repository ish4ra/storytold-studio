/**
 * Beat times (seconds from scene start) for the Lake Nyos Short. The first keys of every scene mirror the
 * `sfx[].atSceneSec` values in episodes/lake-nyos-1986-3d.json: keep them in sync.
 * Keys after the `// silent` markers are picture-only beats placed on the narrator's words.
 */
export const CUES = {
  silence: {
    boom: 0.05,
    // silent
    lampsFrom: 1.0, lampsTo: 9.6, mistFull: 7.4,
  },
  toll: {
    heartbeat: 0.5,
    // silent: rings land on the numbers
    ringEvery: 0.42, livestock: 4.8, flame: 7.4,
  },
  redLake: {
    riser: 0.2,
    // silent: "Overnight" stirs the blue, "turned deep rusty red" finishes it
    stir: 2.9, turn: 4.0, red: 6.5,
  },
  soda: {
    hiss: 2.8,
    // silent
    magma: 5.6, bottom: 8.2, trapped: 9.7, bottle: 12.1,
  },
  eruption: {
    slide: 0.6, breach: 2.4, splash: 3.0,
    // silent: full height lands on "exploded three hundred feet"
    impact: 1.35, tower: 9.3, full: 10.6,
  },
  river: {
    spill: 0.4,
    // silent
    race: 5.4, silent: 9.2, end: 12.6,
  },
  fountains: {
    clank: 0.5, jet: 3.2,
    // silent
    bottom: 3.05, tall: 8.4, full: 9.9, clear: 10.6, calm: 13.3, wide: 13.9,
  },
} as const;
