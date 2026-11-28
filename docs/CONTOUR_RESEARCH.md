# Minimum-diameter contour fill

The reference-spacing portrait packer used in the trial finds subpixel maxima across four directions in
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
Revisit diameter retries only when a visible target contour survives sampling
and ink assignment, candidate diagnostics isolate footprint sizing as the reason
for missing marks on that contour, and a matched final-dot proof improves the
contour itself. Whole-image coverage can help diagnose changes. Visual review
at print size determines whether the shape reads more clearly.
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

## Saucer arc relocation (November 26)

The [Santa reference and saucer close-up](WINTER_REFERENCE.md#transfer-check-on-a-photographed-saucer)
suggested a narrower question. Can existing red dots make the upper-right
saucer arc easier to follow if their centers move toward its measured edge?

For the 10 × 8 in coffee proof, we chose one region by hand in the 240 × 156
detailed ink field (x 162–193, y 48–91). Starting inside the saucer at
(170, 65), the trial followed connected red ink codes 1, 2 and 3. It considered
nearby existing dots and allowed up to two detailed samples of travel within
each dot's original grid cell. Each relocated disk had to fit entirely inside
its original assigned ink and satisfy the normal reference spacing rule against
all neighbors. The research overlay replays positions for this fixture only.

| Color budget | Moved / eligible | Total marks | Maximum move |
| ------------ | ---------------: | ----------: | -----------: |
| 12           |            6 / 8 |       1,275 |      1.95 mm |
| 60           |            8 / 9 |       1,150 |      1.83 mm |

At 12 colors one red dot projects toward the wood, but the row still breaks
direction. At 60 colors a short section follows the curve more closely in the
enlargement. In both whole pages the saucer reads about as clearly before and
after. The red fill and diagonal wood grain survive. **Keep current placement.**
Another placement trial needs a source-supported boundary whose loss makes a
subject or accessory hard to recognize on the whole page.

[12-color detail](research/coffee-arc-relocation-12-detail.png) ·
[60-color detail](research/coffee-arc-relocation-60-detail.png) ·
[12-color whole page](research/coffee-arc-relocation-12.png) ·
[60-color whole page](research/coffee-arc-relocation-60.png) ·
[60-color printable baseline](research/coffee-arc-relocation-60-correction.pdf) ·
[60-color printable candidate](research/coffee-arc-relocation-60-arc-relocation.pdf)

The six browser arms covered unpainted, current Simplify and relocated outputs
at both budgets. Replay matched the archived current-Simplify fields and all
mark records except the selected centers. Counts, IDs, assigned inks, glyphs,
diameters and order matched. The browser observed zero external requests.
All four comparison PDFs were reviewed digitally. Physical printing remains open.

With Vite running, use a fresh temporary directory from the repository root:

```sh
trial=$(mktemp -d /tmp/picturetodots-arc.XXXXXX)
node scripts/recognition-research.mjs --brush --only coffee-wood --page 10x8 --crop-page 10x8 --fields --output "$trial/base"
node scripts/research/coffee-arc-relocation.mjs "$trial/base" "$trial"
node scripts/recognition-research.mjs --brush --only coffee-wood --page 10x8 --crop-page 10x8 --fields --arms "$trial/arms.json" --output "$trial/proofs"
node scripts/research/coffee-arc-relocation.mjs "$trial/base" "$trial" "$trial/proofs"
python3 scripts/research/render-coffee-arc.py "$trial/proofs" 12 "$trial/detail-12.png"
python3 scripts/research/render-coffee-arc.py "$trial/proofs" 60 "$trial/detail-60.png"
```

The detail renderer requires Pillow. The two default harness budgets are 12 and 60.
