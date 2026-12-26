# Handoff

## Milestone 16 · release candidate

**Preserve whites** now restrains dark-neutral shading via a continuous `gray.light` ramp (`meanCutoff = Math.min(248, whiteFloor)` in `src/preserve-whites.ts`), keeping bright whites clean when the lightest available neutral is dark (such as Maui 18) while preserving seams and leaving `preserveWhites: false` and saved `whiteMarksV1` projects intact. Under **Portrait Simplification** Dot Art, explicit **Preserve** strokes now contribute local dark-contrast evidence (`manualFeatureEvidence` in `src/portrait.ts`, `manualKeep` enabled in `src/features.ts`) to recover small dark non-face details (such as animal or plush eyes) without changing unbrushed photos. Milestone 14C is on main at `15a09ca`.

Verified in this isolated `main`-based release copy: **120 unit tests (21 files), production build, and 59 Chromium E2E scenarios**. Physical marker prints and real-device Safari/Firefox/iOS checks remain open.

## Milestone 14C · released on main (`15a09ca`)

The [detail brush](../README.md) has Fine, Medium and Broad shortcuts, whole-stroke erase, history, optional overlays and a matched whole-page or last-stroke comparison. Before omits all strokes. Color Accuracy ignores the brush. Finish brushing before manual recoloring. Rendering algorithms and the saved stroke format are unchanged. Milestone 13C is on main at `fe8a9c9`.

An isolated copy with matching source and tests passed 118 unit tests, the production build and 59 Chromium cases, including desktop editing, matched zoom, save/reopen and mobile touch. Verified local screenshots for the toy and tie at 8 × 10 Medium Advanced. Physical prints and real-device Safari are still pending.

## Milestone 13C · release candidate

[Preserve whites](../README.md) is opt-in for Portrait Simplification adaptive v3 dots. The worker saves sparse mark overrides. Manual edits take precedence. No suitable page neutral leaves the original intact. The implementation matched 23 of 25 research outputs, deliberately skipping brown edge-only changes on Coffee and Plant. Small pale features can still disappear. Physical prints remain unverified.

Verified in an isolated main-based copy with matching src and tests. All 118 unit tests, production build and all 57 Playwright cases passed. Three saved-project PDF pairs (dog, white shirt, crew) matched the 13B artwork and templates pixel for pixel. Prettier and diff checks passed on feature files.

## Milestone 8C · release candidate

[Find additional faces](../README.md) checks nine overlapping areas on demand and verifies candidates at a second scale. Whole-page and matched close-up previews support Keep current or Use enhanced. Applying is undoable. Confirmed detections are saved separately for the matching portrait crop and rotation.

Isolated checks passed 112/112 unit tests, production build, 56/56 Chromium tests and Prettier for changed source and tests. All 16 sample SVG and colored PNG exports matched 8B byte for byte. In 20 framings at 8 × 10, Medium, Advanced, all 40 baseline and 40 experimental colored and lettered renders matched the earlier proofs pixel for pixel. Four framings from two photos gained faces. The spacesuit false detection was rejected. Physical devices, print and broader group photos remain unverified. Milestone 9 is on hold.

## Milestone 8B · release candidate

[Portrait Simplification](../README.md) retries local face detection only when the accepted crop contains no original face center. Recovery is limited to the portrait conversion and its diagnostics. Saved pages can opt in through Strategies with undo and redo. No group-wide face search.

Isolated checks passed 100/100 unit tests, production build, 54/54 Chromium tests and Prettier for changed source and tests. All 16 sample SVG and colored PNG exports matched Milestone 5 byte for byte. All 26 colored and lettered benchmark pages matched the Milestone 8 experiment at 8 × 10, Medium, Advanced. Four crops from two photos recovered faces and nine crops stayed unchanged. Real-device performance and print remain unverified. Milestone 8C is on hold.

## Milestone 5 · release candidate

[Marker Sets](../README.md) adds search, status filters, local saved copies and optional digital color comparisons. Studio swatches show usage and color source. Rendering algorithms are unchanged. Isolated checks passed 90/90 unit tests, production build, 52/52 Chromium scenarios and Prettier for changed source and tests. All 16 sample SVG and colored PNG files matched Milestone 4 byte for byte. Reviewed desktop and emulated phone screenshots. Physical ink, real devices and Safari remain unverified. Milestone 6 is on hold.

## Milestone 4 · release candidate

Built on the local Milestone 3 changes. The [mobile studio](../README.md) adds touch navigation, a resizable phone panel, side-by-side tablet controls and persistent crop actions. Isolated checks passed 82/82 unit tests, the production build and 49/49 Chromium scenarios. All 16 sample SVG and colored PNG files matched Milestone 3 byte for byte. Chromium emulation covered 320 × 568, 390 × 844, 844 × 390 and 820 × 1180. Physical devices, Safari and print remain unverified.

## Milestone 3 · release candidate

Home opens pictures, samples and recent pages directly. The desktop studio groups paper with framing, keeps three main previews, moves specialist views and shape tools into menus, filters swatches by page usage and can hide both panels. See the [studio workflow](../README.md). An isolated run passed 82/82 unit tests, the production build and 45/45 Chromium scenarios. All eight sample SVGs and eight colored PNGs matched Milestone 2 byte for byte. Narrow desktop panels still scroll. Real-device Safari and physical prints remain unverified.

## Milestone 2 · release candidate

The opt-in Portrait Simplification shortcut applies 8 × 10 in, Medium (36 columns) and Advanced (up to 12 colors). The earlier preset now names Feature Preservation. Both support Undo. On the astronaut fixture the shortcut and manual selections produced identical colored SVGs. An isolated run passed 82/82 unit tests, the production build and 42/42 Chromium scenarios, including Undo, Redo and reopening. The user's portrait and physical print remain untested in this run.

## Milestone 1 · release candidate

Supplier ZIPs now contain nine files. Keep editable backups private and regenerate older packages before sharing. Template and colored PDFs have separate buttons, and bleed marks face outward. Saving and exporting require matching artwork, with a save exception for an unrendered crop draft. Failed conversions and storage startup can be retried. Notebook writes now confirm persistence and roll back on failure.

An isolated copy preserved existing examples. `npm test` passed 80/80, `npm run build` passed and `npm run test:e2e` passed 41/41 Chromium scenarios, including interrupted imports. Changed source and tests passed Prettier. Physical prints and real-device checks remain pending. Portrait controls are unchanged. Deployment remains pending.

## Shape-first and crop release

New Shape-first drafts use source-colored fills and contours with rows aligned to each shape. Saved colors and blank regions are retained. The crop editor shows approximate face width when detected. Local verification passed with 78 unit tests, a production build and 37 Chromium tests. Physical print review remains pending. Research prototypes remain on the working branch.

## Subject-aware Dither ready for digital review

Dither now has an optional subject-aware background reduction control. At
35%, the Situation Room wall patch fell from 130 to 69 dots and the face
from 582 to 581. The pale suit showed no clear improvement. The rocket
fell back to ordinary Dither. See the [matched results](research/SUBJECT_AWARE_DITHER.md).
The build, 68 unit tests and 34 Chromium scenarios passed. Twelve unmasked
worker/layout cases and all 21 freshly replayed regular fixture outputs
matched their earlier results byte for byte. The pale-detail sweep is pending.

## Awaiting physical print review

Print the [three test sheets at actual size](research/PRINT_TEST.md). Each
is a single 8 × 10 inch page. The production build, 65 unit tests and 33
Chromium scenarios passed; all 21 archived regular proof results matched
their replays byte for byte. Real-marker readability and ink merging are
unverified while markers are unavailable.

## Eyeglass research closed

Whole-cell averaging stays. Neither majority-cluster nor darkest-pixel
sampling made the rim read as a line. At 0.79–0.95 cell wide, the bright rim
and darker eye can share a cell with only one dot. Weighting all 13 traced
cells at 8 and testing each of 51 unused markers separated no merged pair.
Lower coverage recovered one near-temple dot, left the far temple blank and
added 20 bare-face and 40 pale-fabric dots. We rejected that rule. Finer local
sampling with adaptive spacing is deferred until physical print review.
[Matched sampling results](research/RIM_SAMPLING.md).

## Shape mask

Dot Art now offers Threshold and Dither before marker selection. Regular
placement centers one dot per occupied cell. Adaptive placement has a separate
opt-in for layout versions 2 and 3. Existing pages keep their saved artwork.
See the [Shape mask guide and print proofs](SHAPE_MASK.md) for controls,
limitations, all seven fixtures and reproduction commands.

The production build, 65 unit tests, and 33 Chromium scenarios passed.
Twelve unmasked worker and
layout cases matched the pre-mask source byte for byte. Digital review covered
30 matched 8 × 10 inch pages. All 21 regular cases reproduced exactly.
Threshold improved broad silhouette separation but lost pale fabric detail.
Complete glasses rims and physical marker prints remain unverified.

## Start here

Read [PRODUCT_DIRECTION](PRODUCT_DIRECTION.md) for visual acceptance,
[ROADMAP](ROADMAP.md) for priorities, and
[IMPORTANCE_BRUSH_RESEARCH](IMPORTANCE_BRUSH_RESEARCH.md) for the completed
brush pass, stage images and reproduction commands.
[INDEX](INDEX.md) routes focused reading; [HISTORY](HISTORY.md) preserves old logs.

## Current baseline

- The last released application baseline was `5331741`, pushed to
  `origin/main` on 2026-11-23; GitHub Pages deployment remains unverified.
  The page-size comparison and per-face editor are local.
- November 25 research baseline verification: **52 unit tests, production build, and 22
  Chromium scenarios passed**. The browser suite covered crop/rotation,
  Undo/Redo, backups, manual recoloring, and worker/cache and legacy
  artwork behavior through the existing feature specs.
- Brush proof: **40 matched arms passed** across five fixtures and two palette
  budgets. The harness checked physical layout and enabled inks, validated
  backup round trips, exported printable pages and observed zero outbound
  requests. The four public stage images and summary are linked in the
  research record. The documented replay reproduced all 40 mark counts,
  minimum gaps, palette lists and input sample hashes.
- Checkout: `codex/portrait-simplification`. The working tree includes
  existing documentation edits plus the local proofs and harness changes.
  Publishing requires explicit authorization.

## Per-face preview (November 27)

Subject Silhouette Dot Art now lets each detected face keep Original tones or
use the default Softened treatment. The six matched 8 × 10 research outputs
replayed exactly with the production worker. Original retained eye/brow accents;
the smile was weak in both treatments. Flat remains deferred. See the
[proofs, replay and behavior](SUBJECT_SIMPLIFICATION.md#per-face-treatment).
The numbered editor previews before applying. Applying clears recolors, and
Undo restores them. Source-space choices survive crop, rotation, reopen and
backup import. Verification passed: 53 unit tests, the production build and all
26 Chromium scenarios. Broader real group photos and physical prints remain open.

## Page-size preview (November 26)

Dot Art now offers **Physical page → Compare page sizes**. It shows current
artwork alongside the normal resize result, including both source crops,
visible dot counts and same-scale 2 × 2 in details. A two-page PDF includes
a one-inch scale check. The default target is 8 × 10 in, or Letter when already
at 8 × 10. Closing preserves edits. Applying uses the existing resize behavior,
including matching cached variants. [Studio comparison](PAGE_SIZE_RESEARCH.md#studio-comparison-november-26)

Verification: 52 unit tests, production build and 24 Chromium tests passed.
The uploaded astronaut test preserved source bytes, framing, artwork and a
manual blank through preview, then matched the applied resize count. A separate
test restored the cached target-size edit. Desktop and 390 px mobile views and
PDF page dimensions were checked. Physical print remains open.

## What the user wants

Recognizable people and objects through coherent silhouettes, clothing and measured
accessories. Quiet the background while retaining its setting. Prefer simple or
soft facial tones to noisy eyes/nose/brows, while retaining meaningful observed
glasses. White clothing must remain distinguishable from white paper/background.
Larger paper is acceptable when explicitly chosen. More dots or higher edge scores
are not sufficient evidence of a better result. Avoid accumulating exceptions.

## Implemented, with limits

- Subject Silhouette uses face-box Gaussian blur, broad measured dark-component
  retention, and retained connected-neutral background tones. This is not semantic
  segmentation; thin frames and colorful/interior clutter remain difficult.
- Explicit **Preserve / emphasize** strokes bypass facial blur at painted source
  pixels. Last stroke wins over Simplify. The 8 × 10 synthetic eyewear proof
  now shows both rims and the bridge surviving palette matching and packing.
- In reference spacing, **Background tone smoothing** and **Background dot reduction**
  are independently adjustable. Old omitted values retain their original coupling;
  earlier artwork without a background field offers explicit Strategies upgrade.
  Density-only edits retain recoloring only when geometry-driving data matches.
- Page presets: 5 × 7, 8 × 10 and Letter, plus custom dimensions. 8 × 10 improved
  the matched public proofs. Normal resizing can alter framing and reset edits;
  the research held source sampling fixed to isolate physical page size.
- Notebook deletion, calibration charts/scan sampling/paper profiles, reversible
  crop/rotation/strokes and local backups already exist. Do not rebuild them as new features.

## Brush decision and next bounded pass

- Keep current Preserve for thin frames. It made the synthetic rims visible
  through printable symbols. The white jacket and pale wall still shared an ink
  even at the full palette budget, leaving a weak shoulder edge.
- Both isolated painted tone smoothing trials were rejected. Neither visibly
  quieted natural clutter, and each made the synthetic shelf compete more with
  the face while adding work. There is no production algorithm change.
- November 25: rejected 35% deterministic thinning inside a painted real wall.
  The patch lost 10 of 30 marks at 12 colors and 5 of 27 at 60. Hair and collar
  remained readable, with little change in subject prominence. The 60-color wall
  looked patchier. All 14 research arms completed, including Chelsea and an
  unpainted identity check. See the
  [matched images, print proofs and replay](IMPORTANCE_BRUSH_RESEARCH.md#painted-wall-coverage-trial-november-25).
- The [coffee cup and wood trial](IMPORTANCE_BRUSH_RESEARCH.md#coffee-cup-on-wood-november-25)
  tested the same rule beside a readable saucer on a denser background. At 12
  and 60 colors the patch lost 34/116 and 31/106 marks. The resulting pale strip
  cut across the grain and the cup was equally recognizable. Close this thinning
  trial. The six painted-run arms and two unpainted-control arms passed the
  matched checks. No production changes.
- Next evidence for the pale-garment problem is a real white-on-pale crop and a
  calibrated neutral palette. The per-face editor is described above.

## Santa reference and measured saucer edge (November 26)

The new private Santa page shows a readable pale beard against dense sky and
coat, carried by a narrow brown chain that follows its scallops. The
[public saucer close-up and cross-sections](WINTER_REFERENCE.md#transfer-check-on-a-photographed-saucer)
show where that idea transfers to a photo. The upper red saucer mass survives
ink matching. The highlight breaks earlier and the lower wood shares saucer
inks. The [matched relocation trial](CONTOUR_RESEARCH.md#saucer-arc-relocation-november-26)
moved six existing red marks at 12 colors and eight at 60 within their original
cells and normal spacing limits. A short section looked clearer enlarged at 60,
with little visible difference on either whole page. Keep current placement.
Six research arms ran, replay matched, and four printable PDFs were reviewed
digitally. Production code was unchanged.

## Do not repeat without new evidence

Warm median face rectangles, span-only dark-component retention, blanket tighter
ordinary spacing, and the tested minimum-diameter contour retry did not meet the
visual goal. Their measured limits and reproduction paths are in
[RECOGNITION_RESEARCH](RECOGNITION_RESEARCH.md) and
[CONTOUR_RESEARCH](CONTOUR_RESEARCH.md). These reject specific trials, not every
alternative contour or density method.

## Working notes

Private reference files and derivatives remain ignored/local. Temporary proofs
may not survive restarts. Public proof images are in `docs/research/`; fixture
attribution is in [tests/fixtures/README](../tests/fixtures/README.md).
Check for an existing Vite server at 127.0.0.1:5173. Do not run the research harness
concurrently with e2e because e2e clears `test-results/`. Reuse bundled vision assets.
See [TESTING](TESTING.md) for exact commands and known limits. Physical ink/letter
readability, varied real portraits, Safari/Firefox and user visual acceptance remain open.

## Documentation audit (2026-11-23)

Reviewed and revised all 21 existing Markdown documents with Sol product,
technical and research audits. Added product direction, an index, a next-session
prompt and an archive of historical handoff logs. Checked 152 local links across
25 documents, formatting and whitespace. No application code changed, no app
tests were rerun, and no deployment check was performed. This documentation
revision remains local.
