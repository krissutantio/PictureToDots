# Subject Silhouette tone experiments — November 2026

The current Subject Silhouette baseline softens facial features, keeps broad
measured contrast where it survives sampling, and retains the scene around the
subject. Use the separate [Portrait Simplification](PORTRAIT_SIMPLIFICATION.md)
strategy for a more literal facial treatment.

The close astronaut proof showed a nearly uniform orange face. The previous
RGB gate grouped warm highlights, shadows, and some brows and lips into one
median inside the detected face box. The blank area was visible in the
prepared image before ink assignment. Placement could reserve space for
measured contrast, but the assigned inks had already lost much of that contrast.

## Matched comparisons

Each row of the browser proof uses the same accepted crop and detection, a
5 × 7 in page, 60 columns, 2–3.2 mm dots, adaptive reference spacing and the
enabled chart-estimated inks. The 12- and 60-color budgets are separate
comparisons. The first run used close and full astronaut crops, a sideways
composite of two copies of that astronaut, Chelsea the cat, and the rocket.
The second run added dark connected glasses drawn onto the public astronaut
source as a controlled fixture. [Fixture attribution](../tests/fixtures/README.md).

| Experiment            | What the proofs showed                                                                                                                                                                 |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Source tones          | Removing the median recovered some eye and mouth contrast. The close 12-color result used 500 dots, the same as the median proof.                                                      |
| Local averaging       | A 3 × 3 sample at half-cell spacing, weighted by RGB similarity, kept most source contrast while reducing small tonal variation. Its packed dots were close to the source-tone result. |
| Luminance groups      | Moving face pixels partway toward three measured luminance levels recovered much of the same structure. It kept more facial detail than the later request called for.                  |
| Reused portrait tones | Applying the existing portrait smoothing and contrast adjustment inside the face produced similar features. It offered no clear advantage over starting with source tones.             |
| Packing variations    | Smaller fallback dots and neighboring-ink support filled more space. With the median still in place, the added marks could not recover the missing facial tones.                       |

Local averaging was informed by bilateral filtering, which weights samples by
spatial proximity and color similarity. This experiment uses a bounded RGB
stencil. [Tomasi and Manduchi, Bilateral Filtering for Gray and Color Images
(1998)](https://users.cs.duke.edu/~tomasi/papers/tomasi/tomasiIccv98.pdf).

The packing audit isolated a second failure with two synthetic ink contours.
Each contour measured 5.70 pt across, just enough for the configured 2 mm
(5.67 pt) minimum. The ordinary candidates attempted larger diameters throughout
both contours and placed zero marks there. Retrying at the configured minimum
recovered four gray dots and six red dots, and kept all 22 marks on the broad
control shape. This synthetic result motivated a matched photo trial. The photo trial found no
clear improvement to the glasses shape and the production packing rule stayed
in place. [Minimum-diameter contour fill](CONTOUR_RESEARCH.md).

## Selected face blur

The user asked to soften eyes, nose, and eyebrows before dot conversion while
keeping broad details such as glasses. Subject Silhouette now applies a
Gaussian blur within the detected face, feathered at its bounds. It retains
strong, dark source pixels when their connected component covers enough of the
face. The component must occupy at least 2% of the sampled face box. The same
evidence restriction reduces dense detail reservations around blurred features
and respects negative importance strokes. This uses measured contrast and
connectivity without an eyewear model or drawn facial features.

In the synthetic-glasses proof, the dark rims and bridge survive in the prepared
tones and detailed assignments while the eyes and brows fade. The packed
60-color proof shows both rims more coherently. The 12-color proof shows short
arcs and gaps. The unmodified astronaut face reads as a soft tonal shape, and
the sideways pair retains two simplified heads and the surrounding scene.
Thin, light, fragmented, or low-contrast frames can disappear. Strong connected
brows, hair, or shadows can survive by the same rule. These proofs use one
source face and synthetic eyewear, so real frames and varied lighting still
need visual review.

| Fixture                      | 12-color dots, median → blur | 60-color dots, median → blur |
| ---------------------------- | ---------------------------: | ---------------------------: |
| Astronaut, close             |                    500 → 480 |                    393 → 366 |
| Astronaut, full              |                    424 → 414 |                    303 → 289 |
| Astronaut, synthetic glasses |                    507 → 490 |                    396 → 369 |
| Sideways astronaut composite |                    430 → 403 |                    334 → 306 |
| Chelsea                      |                    472 → 472 |                    344 → 344 |
| Rocket                       |                    610 → 610 |                    451 → 451 |

## Thin-frame retention experiment

An alternative retained a connected dark component if its width or height
reached half the shorter side of the sampled face box. On a flat, binary
100 × 100 pixel face control, it retained all 163 dark pixels of the connected
one-pixel frame. The 2% area rule retained zero of those pixels. Both rules
kept all 310 pixels of a connected two-pixel frame. Removing its bridge left
two separate rims and both rules retained zero rim pixels.

The browser comparison drew antialiased rims and a bridge onto the astronaut
at two stroke widths before standard image sampling. At half the original
stroke width, both rules lost the recognizable rims in the prepared tones and
packed dots at 12 and 60 colors. The span rule changed some hair and neck
tones and showed no clear improvement on the thicker frame at either budget.
The area rule stays in production. The binary control shows what span can keep
when the dark pixels are already connected. The sampled proofs provide no
visual gain to justify additional frame-retention rules.

| Fixture                      | 12-color dots, area → span | 60-color dots, area → span |
| ---------------------------- | -------------------------: | -------------------------: |
| Astronaut, close             |                  480 → 480 |                  366 → 366 |
| Astronaut, synthetic glasses |                  490 → 486 |                  369 → 367 |
| Astronaut, thinner glasses   |                  484 → 478 |                  364 → 361 |

The six matched browser cases held the crop, sampling, inks and physical dot
limits fixed. Chromium recorded zero external HTTP requests.

## Tighter dot spacing experiment

The winter-scene reference prompted a separate test of dot spacing. The
reference-spacing packer normally requires a center distance of 1.35 times the
sum of the dot or glyph footprint radii plus 1.2 pt. It already uses a constant
0.45 mm gap between reserved detail marks. The trial extended that same gap to
all pairs. The accepted crop, prepared pixels, ink assignments, candidate IDs,
footprints and 2–3.2 mm dot settings were fixed within each comparison.

| Page      | Total dots, current → tighter | Face dots, current → tighter | Ink coverage, current → tighter |
| --------- | ----------------------------: | ---------------------------: | ------------------------------: |
| 5 × 7 in  |                     490 → 734 |                    120 → 188 |                   14.6% → 22.2% |
| 8 × 10 in |                   1297 → 1935 |                    319 → 465 |                   15.8% → 23.6% |

Both pages used the same close astronaut crop with the thicker synthetic rims,
60 sampling columns and 12 inks. At 5 × 7 in, tighter packing strengthened the
suit collar and some short frame arcs. The glasses remained fragmented. At
8 × 10 in, both rims were already visible with current spacing. Tighter spacing
mostly deepened the surrounding hair, suit and backdrop. It adds about half
again as many dots at either size, so it remains a research arm.

All shared marks had identical bounds, colors and coordinates. Both arms passed
minimum gap, footprint bounds, paper cutouts, palette and exact backup geometry
checks. Chromium recorded zero external HTTP requests.

## Reproduce the proofs

Start the local Vite server with `npm run dev`, then run the harness in a
second terminal.

```sh
node scripts/recognition-research.mjs --arms scripts/research/face-arms.json
```

The harness samples each source once and runs the current implementation
alongside the median, source, local-average and luminance-group overlays.
It saves four stages per result plus a dots-only sheet and JSON summary in
the temporary output directory. The `--only astronaut-glasses-synthetic`
and `--budget 12` flags select a single proof. For the thinner-frame fixture,
pass `--only astronaut-glasses-thin`.

All 12 final matched cases checked sampling dimensions, enabled ink membership,
mark IDs, actual dot and glyph bounds and spacing, paper cutouts, and exact
backup placement and source bytes. Local inference found both faces in the
sideways composite. Chromium recorded zero external HTTP requests. Physical
ink and paper are still unverified. [Testing notes](TESTING.md).

## Next evidence to collect

- For a broken eyewear rim or subject outline, locate the first loss in the
  sampled source, prepared tones, selected inks, detailed assignments or
  packed dots. Compare the final print-size view with the baseline.
- Test the existing **Preserve / emphasize** correction at fixed settings. The
  sampled-tone proof shows a blur bypass. Success still requires meaningful
  contrast in the selected inks and a coherent edge in the packed dots. Use
  real eyewear when available and review background context and neighboring
  facial features alongside the painted area.
- Test local **Simplify** on colorful and enclosed clutter, which the neutral
  border estimate often misses. Check how much of the scene remains readable
  and whether a nearby subject outline stays intact. Evaluate one change at
  the stage that needs it before adding more recognition or packing rules.

Repeat the span trial only with sampled real-photo evidence that clearly
identifies component selection as the failure and supports a visible gain.
Revisit ordinary spacing only when the target survives the ink stages, spacing
is the demonstrated bottleneck, and a matched proof shows a better target
without disproportionate increases in background coverage or coloring effort.

## Deferred placement experiment

Secord uses weighted centroidal Voronoi diagrams to represent grayscale tone
through the density of stipples. A marker-page prototype would need to place
each dot within measured support for an enabled ink and enforce physical dot
diameters, glyph footprints, paper cutouts, and spacing. Stable mark IDs and
saved artwork geometry would also need coverage before adopting a new layout.
[Adrian Secord, Weighted Voronoi Stippling (2002)](https://www.cs.ubc.ca/labs/imager/tr/2002/secord2002b/).
