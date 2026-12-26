/**
 * Beat times (seconds from scene start) for the Bank Vault Glass Trap Short. The first keys of every scene
 * mirror the `sfx[].atSceneSec` values in episodes/bank-vault-glass-trap-asmr-3d.json: keep them in sync.
 * Keys after the `// silent` markers are picture-only beats placed on the narrator's words.
 */
export const CUES = {
  hook: {
    crack: 0.25, snap: 1.1, slam: 1.7,
    // silent: time runs backwards until the pane is whole again on "pane of glass", then the trap fires once more
    rewind: 2.35, whole: 3.35, recrack: 5.0, reburst: 5.75, jam: 6.45,
  },
  bolts: {
    wheel: 0.4, engage: 2.2, seat: 3.4,
    // silent
    sweep: 4.5,
  },
  timelock: {
    tick: 0.5, gears: 2.0, click: 3.8,
    // silent
    expires: 6.3, tryOpen: 7.72, code: 9.1,
  },
  trap: {
    ping: 0.5, shatter: 7.0, snap: 8.12, slam: 9.7,
    // silent
    cables: 3.7, drill: 5.95, travel: 8.45,
  },
  sealed: {
    dial: 0.6, jam: 2.4,
    // silent
    pull: 3.2, ask: 5.0, glow: 7.0,
  },
} as const;
