# Feature roadmap

Start with a matched Dot Art proof of the current controls. The target is a
recognizable subject with coherent outlines and a quieter setting that still
shows meaningful shapes and colors. Distinguish white paper from white clothing,
soften small eye, nose and brow detail, and preserve glasses where the source
supports a visible frame. Judge the result in the colored output and the
printable template.

## 1. Keep and Simplify brush — first proof complete

The reversible source-space **Preserve / emphasize** stroke now keeps painted
source tones through face blur and protects painted neutral regions from the
background average. **Simplify** lowers placement priority. The current
background estimate reaches connected neutral regions from the border. The
[thin-edge tone proof](research/manual-keep-tones.png) ends before ink matching
and packing.

The matched 8 × 10 in brush proof now covers ink assignments, packed dots and
printable symbols. Preserve made the synthetic thin rims visible. The synthetic
white-jacket edge remained weak where jacket and background matched to the same
ink. Two local painted smoothing trials gave clutter added prominence and were
rejected. See [Importance Brush Research](IMPORTANCE_BRUSH_RESEARCH.md) for the
public comparisons and next hypotheses.

The matched astronaut-wall trial also rejected deterministic thinning inside
the painted area. The denser coffee-table trial produced a pale strip across
the grain. Close this thinning approach. Reuse the importance editor and source
measurements. Verify stroke precedence, Undo/Redo, crop and rotation, backup
round trips, stable saved artwork and original bytes.

## 2. Separate subject and background detail — verify, then refine

Subject Silhouette already separates **Texture removal**, **Background tone
smoothing** and **Background dot reduction** in reference spacing. The
[public reduction comparison](research/background-dot-reduction.png) shows that
reduction can change coverage while holding subject geometry fixed. This proof
uses a neutral backdrop. Colored clutter and white-on-white edges remain open.

Use a white garment against a bright background and a colorful or interior
scene to check independence in both directions. Hold page size, crop, sampling
grid, enabled palette, color budget and physical dot limits fixed in each
comparison. Readability of meaningful background outlines and clothing edges
is the visual acceptance check. Consider broader subject controls only after
the current controls and local corrections have been evaluated.
[Subject Silhouette](SUBJECT_SIMPLIFICATION.md)

## 3. Per-face treatment preview — Original and Softened

In Subject Silhouette Dot Art, **Face treatments** shows detected faces in
the current crop. Choose Original or Softened for each face, compare the
colored pages and explicitly apply the result. Choices use source-space boxes
so reframing and rotation preserve the intended face. The
[matched two-face proof](SUBJECT_SIMPLIFICATION.md#per-face-treatment)
showed eye and brow accents surviving Original. A distinct Flat option still
needs a measured treatment with a recognizable benefit in the finished dots.

## 4. Page-size comparison — implemented for Dot Art

Physical page compares the current artwork with an 8 × 10 in preview, or with
Letter when starting at 8 × 10. Both columns show the source framing, colored
page, visible dot count and same-scale detail. The two-page symbol PDF includes
a one-inch scale check on each page. The comparison uses the normal conversion
for the proposed size with the current ink, grid and physical settings.
Applying a size remains explicit. Physical print validation is open.
[Page Size Research](PAGE_SIZE_RESEARCH.md)

## 5. Local marker calibration — workflow available, review proposed

The studio already provides printable swatch charts, cropped-scan sampling,
white-reference correction and named local paper profiles. Default numbered
RGB estimates come from the retailer chart. The next refinement is per-swatch
review and correction before applying a capture, with paper, lighting and
capture conditions recorded alongside the profile.

Verify estimates with a real filled chart under the same conditions after
ink dry-down. Preserve marker codes and symbols on save or export, keep
captures local, and apply a changed palette to existing artwork only by
explicit choice.
[Palette](PALETTE.md)

## 6. Measured contour-guided dot placement — experimental

Reference spacing already reserves some dots for measured portrait ridges.
The minimum-diameter contour retry was rejected after 16 matched cases added
no clear improvement to glasses shape. The uniform gap reduction added
roughly 50% more dots and mainly darkened broad areas. The current production
packing remains in use. Investigate another contour approach only if the
matched brush proof shows usable frame evidence surviving ink matching and
being lost at placement.

A candidate needs a visible gain in contour continuity and preserved scene
context at matched crop, inks, physical sizes and spacing limits. Record dot
counts, local coverage and fill effort. Check source support, collisions,
bounds, deterministic output and stable edit IDs. Confirm the improvement at
actual print size where possible.
[Contour Research](CONTOUR_RESEARCH.md) · [Portrait Detail Experiments](PORTRAIT_DETAIL_EXPERIMENTS.md)

## Deferred and manual work

- Illustrated contour and hatching Line Art is deferred. The existing
  segmented mode remains available. [Line Art Reference](LINE_ART_REFERENCE.md)
- UI polish is documented separately. Prioritize the artwork proofs.
  [UI Design Notes](UI_DESIGN_NOTES.md)
- Physical symbol and ink proofs, real iPhone installation, Safari/Firefox
  checks and the user's judgment of likeness remain open.
