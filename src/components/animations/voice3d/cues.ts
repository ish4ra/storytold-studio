/**
 * Beat times (seconds from scene start) for the Recorded Voice Short. `click`, `glitch`, `emit`,
 * `drum`, `surgeA/B`, `swell`, `lock`, `snap` and `phone` mirror the `sfx[].atSceneSec` values in
 * episodes/recorded-voice-asmr-3d.json: keep them in sync. The others are silent in-between beats
 * placed on the narrator's words, so the picture changes about every two seconds.
 */
export const CUES = {
  hook: { click: 0.15, glitch: 2.2, dive: 3.0, head: 4.4, reason: 5.4 },
  air: { emit: 0.5, drum: 2.8, only: 3.9 },
  bone: { surgeA: 0.8, open: 1.2, surgeB: 3.4, air: 3.9, bones: 5.3, skull: 7.4, ear: 9.0 },
  boost: { swell: 0.5, lock: 2.6, rise: 3.5, warm: 4.5 },
  strip: { snap: 0.4, phone: 3.2, close: 4.0, everyone: 5.4, ask: 8.0, hate: 9.25 },
} as const;
