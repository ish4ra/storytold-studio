# Video 3 — Keyframe visual prompts (non-Higgsfield)

**Workflow used:** every plate was *painted procedurally in Python* (`build/keyframes.py`: NumPy + Pillow + OpenCV vector shapes at 2× supersampling, Catmull-Rom silhouettes, procedural winter trees, wood grain, rain streaks, light cones, haze, rim light, ink edges, halftone, split-tone grade). **No AI image generator was used and 0 Higgsfield credits were touched.** The CRT terminal, tape strip, file cards, stamps and HUDs are drawn live in `build/build.py` and tracked to the plate coordinates stored in `meta.json`.

Shared style line: *graphic-novel motion-comic, Cold-War espionage noir in the rain, slate-blue dusk, wet asphalt reflections, warm office tungsten, red classified stamps, a single strip of white signal tape, crisp ink edges, subtle halftone, film grain, 9:16 vertical, no text unless stated.*

| Plate | Prompt |
|---|---|
| `k01_park_sign` | Bare winter woods at dusk in steady rain, a wet path, a routed wooden park sign reading "FOXSTONE PARK" on two posts, a middle-aged man in a dark overcoat standing at the left post, distant sodium streetlight glow. |
| `k02_hq` | A brutalist concrete government headquarters at night in the rain: a grid of dark windows with a few warm tungsten-lit offices, ground-floor pillars, streetlights, wet street reflections, an overcoat figure walking in the foreground. |
| `k03_terminal` | Late-night 1990s government office: venetian-blind light stripes on the wall, a beige CRT computer glowing green on a wooden desk, a desk lamp, a man seated with his back to the camera. Screen left blank. |
| `k04_tunnel` | Architectural cross-section: an embassy building silhouette at street level in the rain, earth strata below, a vertical access shaft down to a lit horizontal surveillance tunnel with lamps and rail ties. |
| `k05_file` | Overhead view of a desk under a lamp: an open manila KGB dossier with a silhouette photo and typed pages, a clear evidence bag with a red seal strip holding a crumpled black plastic fragment, and an audio cassette tape. |
| `k06_office` | Cramped headquarters office under fluorescent light: a man in a suit at a desk with a CRT, a young assistant at a foreground desk with his back to the camera, a black ceiling dome camera with a red light in the corner, venetian blinds. |
| `k07_footbridge` | A wooden footbridge with railings over a creek in a dark wooded park in heavy rain, a lone figure in an overcoat crossing, a taped-up dark bundle hidden in shadow under the deck. |
| `k08_arrest` | Night roadside by a park: a parked car with headlights on, red and blue strobe wash, several agents in silhouette closing in with flashlights crossing on a man in an overcoat at the centre, rain. |
| `k09_tape` | Extreme close-up of a weathered wet wooden signpost with a single strip of white adhesive tape across it, rain streaks, out-of-focus slate-blue woods behind. |
