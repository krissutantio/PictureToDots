# Larger portrait proofs

**8 × 10 in** is the first larger size to try for a closely framed portrait. In
the matched astronaut proofs, the collar and hair read more clearly than at
5 × 7 in, and the 12-color synthetic glasses show two recognizable rims. US
Letter (8.5 × 11 in) adds some definition to the full-scene suit and helmet, with
about 19–30% more dots than 8 × 10 in. The blur still softens the eyes and nose.

[Compare accepted crops](research/page-size-12-full.png) ·
[Compare face details](research/page-size-12-faces.png) ·
[Download measurements](research/page-size-summary.json)

## Matched geometry

The public astronaut photo supplied the close and full views. The synthetic
fixture adds dark rims and a bridge to the close source. All 18 Chromium cases
used the November 22 Subject Silhouette face-blur implementation, adaptive v3 reference spacing,
60 columns, the same enabled chart-estimate palette, 2–3.2 mm dot limits, a
0.25 in margin and 0.6 in binding. Each fixture and palette budget kept its
5 × 7 crop, sampled pixels, prepared tones, full artwork and ink assignments
identical across the three sizes. The harness changed the physical placement
area after sampling. The on-page legend wraps according to page width and the
color budget, so available artwork height can differ between 12 and 60 colors.
[Public fixture attribution](../tests/fixtures/README.md)

| Sheet       | Max artwork, 12 colors | Max artwork, 60 colors | Dots per sq in of artwork | Ink area coverage |
| ----------- | ---------------------: | ---------------------: | ------------------------: | ----------------: |
| 5 × 7 in    |         4.46 × 5.13 in |         3.96 × 4.55 in |                 16.0–21.4 |        10.8–14.6% |
| 8 × 10 in   |         7.15 × 8.22 in |         6.86 × 7.89 in |                 19.9–22.1 |        13.9–15.8% |
| 8.5 × 11 in |         7.93 × 9.12 in |         7.73 × 8.89 in |                 20.3–21.5 |        14.3–15.5% |

At 12 colors, the full portrait went from 414 to 1,206 to 1,520 dots, with
33, 89 and 113 centers inside the detected face box. The larger proofs make
the head, collar and clothing easier to distinguish. The unadorned face keeps
its soft tonal treatment, with a pink mouth region and little eye or nose
structure. Synthetic dark frames have more closely sampled contours relative
to the head. At 60 colors the small proof already shows both heavy rims. The
larger 60-color proofs add contour definition around the portrait, while their
individual frame marks look finer relative to the face.

To check whether the extra dots trace the rims, the proof sampled the 409
detail-resolution pixel centers where adding synthetic glasses reduced RGB
luma by at least 25 points to below 100 on a 0–255 scale. In the 12-color proof,
dark ink dots cover 49.6%, 55.7% and 54.3% of these centers. At 60 colors they
cover 63.8%, 53.5% and 54.3%. The dark-ink assignments cover every sampled
center at all three sizes for both budgets. This measures painted area over one
synthetic frame. Compare the proof images for contour continuity.

All 18 cases passed mark and glyph bounds, physical diameters, enabled palette,
paper cutouts, mark IDs, minimum gap and backup round-trip checks. The narrowest
measured footprint gap was 0.450 mm. Chromium recorded zero external HTTP
requests. Physical ink and paper were not tested.

## Compare with the winter example

The supplied private Lifelines page guided visual review for spacing. Its
snowbank curves use closely spaced same-color dots and its broad fills are
dense. Our larger portrait proofs still use the same physical spacing rule.
Their dot density is similar across sizes, so scaling the sheet leaves that
difference visible. The retail product's outside size is documented. The
reference sheet's dimensions, stamp diameters and actual ink coverage remain
unmeasured. [Winter reference notes](WINTER_REFERENCE.md)

In the app, choose the larger size under **Physical page**, then review the crop.
Changing the page's aspect ratio can reframe the source during normal
conversion. The experiment froze the crop to isolate physical placement.

## Studio comparison (November 26)

Open **Physical page → Compare page sizes** in Dot Art after the current
conversion finishes. The studio compares the current page with 8 × 10 in,
or Letter when the current page is already 8 × 10. The current side includes
manual coloring and blank marks. The proposed size uses the same crop and
conversion logic as applying a size, including eligible saved artwork. Changing
the sheet aspect ratio can change the visible part of the source and the number
of grid rows. Both columns use the same grid column count and marker limits.

Each card shows its own source crop and colored page. The two 2 × 2 in detail
views use the same physical scale and share a point in the source, favoring a
detected face center when it is visible in both crops. The two-page printable
template uses the respective sheet sizes and includes a one-inch check on each
page. Closing the dialog leaves the project intact. **Use** follows the existing
page-size change flow.

## Next matched proof

Run the full conversion with current brush controls on a thin frame and a
white garment or colorful scene. Compare 5 × 7 in with an explicitly chosen
8 × 10 in if the smaller sheet loses a measured outline, holding ink palette,
sampling settings and dot limits fixed. Freeze the crop when isolating size
and review framing separately in the regular conversion flow. Inspect the
colored dots, template at 100% print scale and counts. Real thin eyewear and user acceptance remain open.
[Feature roadmap](ROADMAP.md)

## Reproduce

Start the local Vite server with `npm run dev`, then run the harness in a second
terminal. Each run produces stage images, saved mark geometry and a JSON
summary in the specified output folder.

```sh
for size in 5x7 8x10 8.5x11; do
  node scripts/recognition-research.mjs --page "$size" \
    --only astronaut-close --only astronaut-full --only astronaut-glasses-synthetic \
    --fields --output "${TMPDIR:-/tmp}/recognition-page-size/$size"
done
```
