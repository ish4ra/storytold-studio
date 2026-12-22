/**
 * Beat times in seconds from each scene's start.
 * Entries marked SFX must match `sfx[].atSceneSec` in episodes/half-brain-caltech-3d.json.
 * Entries marked VO follow the recorded narration (src/data/active-episode.json word timings).
 */
export const CUES = {
  hook: { blade: 0.2 /* SFX glass-tap */, snap: 1.3 /* SFX cable-snap */, later: 3.7 /* VO "Twenty years later" */, lab: 5.7 /* VO "California lab" */, chat: 7.2 },
  seizure: { strike: 0.3 /* SFX impact-boom */, remove: 2.7 /* VO "take out" */, empty: 5.2 /* VO "leaving half" */ },
  scan: { ring: 0.5 /* SFX hydraulic-hiss */, slice: 2.4 /* SFX crisp-click */, year: 5.6 /* VO "Then in 2019" */, six: 8.7 /* VO "put six" */ },
  rewire: { locks: [0.6, 2.0, 3.5, 5.0] /* SFX */, cascade: 5.5, reveal: 8.7 /* VO "have reorganized itself" */, links: 10.6 },
  compare: { ignite: 2.2 /* SFX glass-tap */, stronger: 4.4 /* VO "stronger" */, both: 5.8 },
  ending: { resilient: 1.7, question: 4.4 /* VO "What is the craziest" */ },
} as const;
