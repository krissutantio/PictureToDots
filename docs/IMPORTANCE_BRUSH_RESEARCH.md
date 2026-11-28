# Importance brush pipeline proofs

## Matched setup

The initial pass compared an unpainted control with one targeted correction in
Subject Silhouette, Dot Art and reference adaptive spacing (v3). It used an
explicit 8 × 10 in page, a fixed accepted crop derived at 5 × 7, 60 grid columns,
the bundled enabled Maui chart-estimate inks and 2–3.2 mm dot limits. The main
comparison used a maximum of 12 colors. A separate diagnostic used the full
60-color budget. Crop, source samples and physical settings matched within
each comparison.

The harness renders the accepted crop, prepared tones, regular ink assignments,
the detailed ink field and colored packed dots. It also exports the printable
symbol page through the app's PDF renderer. The proof fixtures are the public
astronaut and Chelsea photos, plus synthetic edits derived from the astronaut.
See [fixture attribution](../tests/fixtures/README.md).

```sh
# With npm run dev already running
node scripts/recognition-research.mjs --brush --page 8x10 --budget 12 --output /tmp/picturetodots-brush-baseline
```

## Existing corrections

| Target                       | Unpainted → painted marks | Visual result                                                                                                                                                                                                                       |
| ---------------------------- | ------------------------: | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Synthetic thin glasses       |             1,289 → 1,298 | Preserve kept both rims and the bridge through blur and ink matching. The final dots read as glasses, though the right rim partly merges with the hair. The rest of the face remains soft.                                          |
| Synthetic white jacket       |             1,181 → 1,196 | Preserve kept a sliver of warmer shoulder-edge ink. Both the jacket and pale backdrop mostly matched to pink, so the edge remains weak in the colored page. The full 60-color run added cyan detail but still shares the pink fill. |
| Astronaut flag               |             1,206 → 1,206 | Simplify left the flag's large colored shape in place. The distracting variation changed little in prepared tones or dots.                                                                                                          |
| Chelsea, nonportrait control |             1,390 → 1,394 | The eyes and face outline remain legible. Simplify made little visible difference at the painted right edge.                                                                                                                        |

Preserve is useful today for the tested eyewear stroke. The 8 × 10 printable
glasses proof measures 576 × 720 pt and shows the rim symbols without an obvious
overlap at digital review scale. Both frames and the jacket are synthetic.
Broader real-photo and physical print review remain open.

[Thin glasses stages](research/brush-thin-glasses.png) ·
[White jacket stages](research/brush-white-jacket.png) ·
[Natural flag stages](research/brush-natural-flag.png)

## Local Simplify trial

Current Simplify lowers placement priority without explicitly smoothing painted
color. We tested two reversible treatments using the existing stroke mask and
a cell-scale 5 × 5 weighted average on prepared tones. The first used the
center pixel's color to protect broad boundaries. The second used a local mean
to guide those weights so that fine speckles would have less influence. Both
feather into the brush boundary and leave Preserve-only cases untouched.

Neither treatment visibly quieted the natural flag or the nonportrait control.
On a **synthetic** three-band shelf with checker texture, both made the painted
blue and green areas more prominent next to the astronaut. The bands were more
coherent, but the patch competed more with the face. At 12 colors the control,
current Simplify, center-guided and local-mean-guided arms placed 1,226, 1,236,
1,260 and 1,274 marks across the page, respectively. At 60 colors they placed
1,042, 1,045, 1,054 and 1,085. Both variants were rejected after independent
review of the prepared fields, colored pages and printable proofs. Production
conversion remains on the existing brush behavior.

[Colorful clutter stages](research/brush-colorful-clutter.png) ·
[All 40 comparison arms and diagnostics](research/brush-summary.json)

The harness checks ink eligibility, matching sample dimensions, unique mark
IDs, configured diameters, circle and label clearance, artwork bounds, paper
exclusion, backup validation, and local-only browser requests. The proof holds
Easy difficulty, Texture removal at 65, Background tone smoothing at 55, and
the default matching Background dot reduction. The crop and brush points for
each fixture are recorded in the harness or summary. The synthetic pattern
tests a controlled failure mode and does not establish performance in a room
with real objects and lighting.

To rerun the archived alternatives against the baseline, apply the patches
to temporary module copies and pass them as arms. This leaves app source alone.

```sh
trial=$(mktemp -d /tmp/picturetodots-brush.XXXXXX)
patch -s -o "$trial/masked.ts" src/subject-simplify.ts < docs/research/masked-local-tones.patch
patch -s -o "$trial/guided.ts" src/subject-simplify.ts < docs/research/guided-local-tones.patch
printf '{"masked-local-tones":{"subject-simplify.ts":"%s/masked.ts"},"guided-local-tones":{"subject-simplify.ts":"%s/guided.ts"}}\n' "$trial" "$trial" > "$trial/arms.json"
node scripts/recognition-research.mjs --brush --page 8x10 --budget 12 --budget 60 --arms "$trial/arms.json" --output "$trial/proofs"
```

The two [center-guided](research/masked-local-tones.patch) and
[local-mean-guided](research/guided-local-tones.patch) patches apply to the
`5331741` source baseline.

## Painted wall coverage trial (November 25)

The astronaut's mottled gray wall picks up pink and blue-gray inks between
the flag and hair. At the same crop and physical settings as the earlier pass,
we compared current Simplify with removing packed marks whose centers fell
inside the effective Simplify stroke. A deterministic mark-ID hash selected
marks with a 35% cutoff. The wall stroke follows source pixels (99, 24),
(105, 62), (112, 100), (109, 126) on the 512 × 512 photograph, with brush
radius 0.075. Chelsea's right edge supplied a nonportrait control.

| Fixture        | Color budget | Removed / current marks inside paint | Local dot area removed |
| -------------- | -----------: | -----------------------------------: | ---------------------: |
| Astronaut wall |           12 |                              10 / 30 |                  31.8% |
| Astronaut wall |           60 |                               5 / 27 |                  16.6% |
| Chelsea        |           12 |                              10 / 24 |                  37.0% |
| Chelsea        |           60 |                               9 / 18 |                  50.4% |

**Decision: reject this coverage rule.** The wall opens slightly, but the hair
and collar were already readable. At 60 colors, the new gaps look patchy.
The flag and shuttle still draw about as much attention. Chelsea's eyes and
muzzle remain readable, with a few more gaps at the right edge. Enlarged
printable pages show fewer symbols there and comparable separation among the
survivors. No physical print was assessed.

[Wall stages, 12 colors](research/painted-coverage-astronaut-wall-12.png) ·
[60 colors](research/painted-coverage-astronaut-wall-60.png) ·
[Printable current Simplify](research/painted-coverage-astronaut-wall-12-correction.pdf) ·
[Printable candidate](research/painted-coverage-astronaut-wall-12-painted-coverage.pdf) ·
[Chelsea, 12 colors](research/painted-coverage-cat-12.png) ·
[60 colors](research/painted-coverage-cat-60.png) ·
[Run summary](research/painted-coverage-summary.json)

All four painted comparisons matched on settings, crop, sampled and prepared
tones, ink assignments and the complete surviving marks. Every removal was
inside the painted mask. The 12-color unpainted Chelsea control matched exactly
(1,390 marks). Both runs reported zero outbound requests. The candidate stays
in the [research patch](research/painted-coverage.patch). The following coffee trial tested coverage on a denser real background. For pale clothing, the next useful
evidence is a real white-on-pale crop and a calibrated neutral palette.

To replay from the repository root with Vite running, use bash or zsh:

```sh
trial=$(mktemp -d /tmp/picturetodots-coverage.XXXXXX)
cp src/{features,types,processor.worker,free-dots}.ts "$trial"
patch -s -p1 -d "$trial" < docs/research/painted-coverage.patch
node --input-type=module - "$trial" <<'JS'
import { writeFileSync } from "node:fs";
import { join } from "node:path";
const dir = process.argv[2];
const files = ["features.ts", "types.ts", "processor.worker.ts", "free-dots.ts"];
const modules = Object.fromEntries(files.map(file => [file, join(dir, file)]));
writeFileSync(join(dir, "arms.json"), JSON.stringify({ "painted-coverage": modules }));
JS
node scripts/recognition-research.mjs --brush --only astronaut-wall --only cat --page 8x10 --budget 12 --budget 60 --fields --arms "$trial/arms.json" --output "$trial/proofs"
node scripts/recognition-research.mjs --only cat --page 8x10 --budget 12 --fields --arms "$trial/arms.json" --output "$trial/negative"
node scripts/research/verify-painted-coverage.mjs "$trial/proofs" "$trial/negative"
```

## Coffee cup on wood (November 25)

The wood grain beside the saucer stays dense in both the colored page and
printable symbols. The saucer's red arc is visible beside the grain, making
this a stronger test of local Simplify than the astronaut wall. We chose a
centered 10 × 8 in landscape crop and page for every arm to keep both the cup
and the right-hand table in frame. The stroke runs down the table beside the
saucer. The stage sheets show its footprint on the photograph.

| Color budget | Current Simplify → candidate marks | Removed inside paint | Local dot area removed |
| ------------ | ---------------------------------: | -------------------: | ---------------------: |
| 12           |                      1,275 → 1,241 |             34 / 116 |                  32.0% |
| 60           |                      1,150 → 1,119 |             31 / 106 |                  30.4% |

The same 35% thinning rule gave the right rim a little breathing room at
12 colors. At both budgets, a pale vertical strip interrupted the diagonal
grain. The cup and saucer were equally recognizable in the whole-page views.
The printable details showed extra spaces in the brush shape. **Keep current
Simplify and close this thinning trial.** A different proposal would need to
explain how it preserves the direction of a texture while quieting it.

The unpainted, current Simplify and candidate outputs used the same crop, samples, palette settings and physical limits
within each budget. Every retained mark matched current Simplify exactly.
All removed centers fell inside the mask. An additional unpainted 12-color
comparison matched exactly. Review was digital.

[12-color stages and stroke footprint](research/painted-coverage-coffee-wood-12.png) ·
[60-color stages](research/painted-coverage-coffee-wood-60.png) ·
[Current printable page](research/painted-coverage-coffee-wood-12-correction.pdf) ·
[Candidate printable page](research/painted-coverage-coffee-wood-12-painted-coverage.pdf) ·
[Run summary](research/painted-coverage-coffee-summary.json) ·
[Photo attribution](../tests/fixtures/README.md)

Reuse the temporary overlay and manifest from the wall trial above, with Vite running:

```sh
node scripts/recognition-research.mjs --brush --only coffee-wood --crop-page 10x8 --page 10x8 --budget 12 --budget 60 --fields --arms "$trial/arms.json" --output "$trial/coffee"
node scripts/recognition-research.mjs --only coffee-wood --crop-page 10x8 --page 10x8 --budget 12 --fields --arms "$trial/arms.json" --output "$trial/coffee-negative"
node scripts/research/verify-painted-coverage.mjs "$trial/coffee" "$trial/coffee-negative"
```
