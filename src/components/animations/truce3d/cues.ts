/**
 * Beat times (seconds from scene start) for the Christmas Truce Short. `flash`, `hero`, `ribbon`,
 * `stepA/B`, `land` and `chill` mirror the `sfx[].atSceneSec` values in
 * episodes/christmas-truce-1914-3d.json: keep them in sync. The rest sit on the narrator's words.
 */
export const CUES = {
  hook: { flash: 0.05, first: 0.7, hero: 2.4, ridge2: 6.1, ridge3: 6.75 },
  carols: { ribbon: 1.2, answer: 3.6, weave: 7.7, silent: 8.7 },
  field: { stepA: 1.8, stepB: 3.2, morning: 5.0, meet: 8.7, shake: 9.3 },
  gifts: { land: 2.8, chocolate: 4.3, ball: 5.6 },
  fade: { chill: 0.2, first: 0.9, lastTree: 5.2, question: 5.5, last: 7.95 },
} as const;
