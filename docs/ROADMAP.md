# Feature roadmap

## High priority

### Keep and Simplify brush

Extend the existing source-space importance editor with direct **Keep** and
**Simplify** controls and a preview of the resulting artwork. The current brush
stores reversible strokes. In Subject Silhouette, positive strokes can protect
source tones from face blur and exclude a painted neutral area from background
averaging. Negative strokes reduce facial placement evidence while broad dark
tones can still survive blur. Background averaging still depends on a
border-connected neutral region. See [Architecture](ARCHITECTURE.md) and
[Subject Simplification](SUBJECT_SIMPLIFICATION.md).

Accept when users can protect observed glasses or clothing edges and quiet
selected texture in a colorful or interior region while broad scene shapes stay
visible. Keep explicit brush intent separate from model hints. Verify overlapping
strokes, undo/redo, undo after crop or rotation, JSON round trips, and unchanged
source bytes.

### Separate subject and background detail

The current Subject Silhouette priority averages estimated background regions
and thins their dots while retaining scene colors. Background tone smoothing,
background dot reduction, and face blur now have separate controls. Build on
those controls to adjust detail across the rest of the subject. Treat estimated
regions as probabilistic and allow brush correction. See
[Subject Simplification](SUBJECT_SIMPLIFICATION.md).

Accept when a matched preview shows that changing background detail preserves
the subject settings, and changing subject detail leaves the background setting
alone. Test a bright neutral wall, white clothing and a colorful outdoor scene.
Verify that meaningful background shapes remain legible and that page settings,
grid resolution, enabled marker palette and physical limits stay fixed.

### Per-face treatment preview

The current face blur uses a global Texture removal setting and preserves broad
measured dark structures. Propose **Original**, **Softened** and **Flat**
previews per detected face. Original uses sampled source tones, Softened
reduces fine texture while retaining broad measured contrast, and Flat uses
broader measured tone groups for abstraction. See
[Recognition Research](RECOGNITION_RESEARCH.md).

Accept when a two-person image can show different choices for each face in a
matched preview before applying. The chosen treatment should survive save and
reload and map to the correct face after crop and rotation. Verify behavior
when a face is clipped or detection is unavailable. Render only detail
supported by source pixels and configured marker sizes.

## Next proofing tools

### Page-size comparison

The current studio offers 5 × 7 in, 8 × 10 in, US Letter and Custom presets.
Matched research held source sampling and physical marker settings fixed across
sizes. Propose a side-by-side page-size preview with total dot counts and
same-scale detail crops, plus an actual-size print proof of those crops. See
[Page Size Research](PAGE_SIZE_RESEARCH.md).

Accept when users can compare 5 × 7 in, 8 × 10 in and Letter from the same source
crop and settings, see the count and physical size of the dots, and print the
detail crops at 100% with a scale check. Preview counts must agree with the
exported artwork. Verify that choosing another size is explicit and that the
comparison explains any framing choice needed when aspect ratios differ.

### Local marker calibration sheet

Current default marker numbers come from the supplied retailer chart. Its RGB
estimates are uncalibrated. The studio already has printable swatch charts,
cropped-scan sampling, white-reference correction, and named paper profiles.
Propose a per-swatch review before applying a capture, with paper and capture
conditions recorded alongside the profile. See [Palette](PALETTE.md).

Accept when the user can inspect and correct each local sample and save or
export the resulting palette with marker codes and symbols intact. Lighting,
shadows, camera white balance and dry-down can affect the estimates. Verify a
real filled chart against the profile under the same lighting. Keep the source
photo and swatch capture local. Existing artwork retains its saved palette
unless the user explicitly applies changes.

## Placement research

### Measured contour-guided dot placement

Current reference spacing already reserves some dots for measured portrait
ridges. Try placing selected dots along repeatable measured contours elsewhere
in Dot Art. Keep this experimental pending matched proofs. See
[Portrait Detail Experiments](PORTRAIT_DETAIL_EXPERIMENTS.md) and
[Adaptive Layout](ADAPTIVE_LAYOUT.md). The
[minimum-diameter contour fill trial](CONTOUR_RESEARCH.md) added marks without
clear improvement to the reviewed frames, so current placement remains in use.

Compare the current layout and candidate on identical crops, page sizes, marker
limits and palettes. Record dot counts, local coverage, contour readability and
any penalty to scene context or fill effort. Check source support, collisions,
spacing, clipping, deterministic output and stable edit IDs before promoting a
candidate. Use physical proofs to judge whether improvements survive printing
and marker fill.

## Deferred illustrated line art

The user deferred illustrated contour and hatching **Line Art**. Keep the
existing segmented line-art mode available. See
[Line Art Reference](LINE_ART_REFERENCE.md) for visual requirements and
acceptance criteria.

## Secondary work

- UI polish candidates are recorded in [UI Design Notes](UI_DESIGN_NOTES.md).
- Print the permanent-symbol key and check the smallest symbols with the
  intended markers and printer.
- Continue real iPhone installation and Safari/Firefox checks.
