# Minimum-diameter contour fill

The existing portrait packer finds subpixel maxima across four directions in
the measured evidence field and uses neighboring values along each ridge to
rank candidates. It gives supported ridges the configured minimum dot size
before filling larger areas. Steger's line extraction estimates both position
and width at subpixel resolution. That distinction matters here because a
center on a ridge still needs enough ink support for a physical marker.
[Carsten Steger, Removing the Bias from Line Detection (1997)](https://mv.in.tum.de/_media/members/steger/publications/1997/cvpr-97-steger.pdf).

We tested a second pass over ordinary portrait candidates whose proposed
diameter failed the ink-footprint check. It retried each at the specified 2 mm
minimum after baseline placement, using the same ink-support, paper, glyph,
bounds and collision checks. Existing marks kept their exact IDs, positions,
inks and dimensions. The earlier synthetic narrow-contour test motivated this
trial. [Tone experiments](RECOGNITION_RESEARCH.md).

| Fixture                           | Page      | Added dots at 12 / 60 inks | Added dots inside detected face boxes |
| --------------------------------- | --------- | -------------------------: | ------------------------------------: |
| Astronaut, close                  | 5 × 7 in  |                    22 / 15 |                                 1 / 2 |
| Astronaut, full                   | 5 × 7 in  |                    22 / 21 |                                 0 / 0 |
| Astronaut, thicker synthetic rims | 5 × 7 in  |                    20 / 16 |                                 1 / 2 |
| Sideways astronaut composite      | 5 × 7 in  |                    12 / 11 |                                 0 / 0 |
| Chelsea and rocket controls       | 5 × 7 in  |                 0 / 0 each |                                     — |
| Astronaut, thicker synthetic rims | 8 × 10 in |                    32 / 30 |                                 0 / 0 |
| Astronaut, thinner synthetic rims | 8 × 10 in |                    34 / 30 |                                 2 / 0 |

In the 5 × 7 in thicker-rim proof, the extra marks mainly fill the suit,
hair and backdrop. The frame remains fragmented. At 8 × 10 in the baseline
already shows more of the thicker rims, and the thin frame remains hard to read
in both arms. As a secondary measure, the 12-ink thicker-frame proof at
8 × 10 in covers 405 high-contrast detailed cell centers with a same-ink dot,
up from 362 of 10,709. A cell qualifies if an orthogonal neighbor is paper
or differs by at least 32 points of 8-bit RGB luminance. This is a coverage
measurement across the image. It does not measure contour continuity or likeness.

**Decision.** Keep current placement. The extra 11 to 34 dots per affected
case provided no clear improvement to the frame shape in the reviewed proofs.
[Matched 5 × 7 in public proof](research/contour-5x7-12-thick.png).

## Reproduce

Apply the [research patch](research/minimum-contour-fill.patch) to a temporary
copy of the baseline module. Start Vite locally with `npm run dev`, then run
the commands from the repository root in a second terminal.

```sh
trial=$(mktemp -d)
patch -o "$trial/free-dots.ts" src/free-dots.ts < docs/research/minimum-contour-fill.patch
printf '{"minimum-contour-fill":{"free-dots.ts":"%s/free-dots.ts"}}\n' "$trial" > "$trial/arms.json"
node scripts/recognition-research.mjs --arms "$trial/arms.json" --output "$trial/5x7" --fields
node scripts/recognition-research.mjs --arms "$trial/arms.json" --output "$trial/8x10" --fields --page 8x10 --only astronaut-glasses-synthetic --only astronaut-glasses-thin
```

All 16 matched cases held crop, source and prepared samples, assignments, artwork
and the physical limits fixed within each pair. Detailed field comparisons
confirmed identical shared marks and a 2 mm diameter for all added marks. The
harness checked enabled palette, dot and glyph bounds, spacing, paper cutouts,
source bytes and exact backup round trips. Chromium recorded zero external
requests. The frame fixtures are synthetic and results are digital.
